import {
  bookingAfterUpload,
  canUploadPhotos,
  isAcceptedPhotoFile,
  originalBlobName,
  type BookingDocument,
  type PhotoDocument,
} from "@wcs/core";
import type { Repositories } from "../repositories/types.js";
import { bookingEntity } from "../payments/booking-entity.js";
import type { OriginalStore } from "./original-store.js";
import type { PreviewQueue } from "./preview-queue.js";

// Starting and finishing a session upload (F-17 AC-004, AC-007 to AC-015). The
// route that calls these admits only the admin. The browser sends the bytes
// straight to the blob through a write-only link; the blob name comes from the
// ids, never from the file name. Nothing here logs, and no error carries a
// file name, a link or a value.

export type UploadErrorCode =
  | "not_found"
  | "booking_closed_to_uploads"
  | "invalid_input"
  | "not_uploading"
  | "original_missing"
  | "unavailable";

export interface UploadContext {
  readonly repositories: Repositories;
  readonly originals: Pick<OriginalStore, "issueUploadUrl" | "stat">;
  readonly queue: PreviewQueue;
  readonly now: Date;
  readonly newId: () => string;
}

export interface UploadFileInput {
  readonly name: string;
  readonly size: number;
  readonly type: string;
}

export type UploadStarted =
  | {
      readonly accepted: true;
      readonly photoId: string;
      readonly uploadUrl: string;
    }
  | { readonly accepted: false; readonly reason: "unsupported_type" };

export type UploadResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: UploadErrorCode };

const fail = (error: UploadErrorCode): UploadResult<never> => ({
  ok: false,
  error,
});

const isFileInput = (file: unknown): file is UploadFileInput => {
  if (typeof file !== "object" || file === null) return false;
  const { name, size, type } = file as Record<string, unknown>;
  return (
    typeof name === "string" &&
    name !== "" &&
    typeof type === "string" &&
    typeof size === "number" &&
    Number.isSafeInteger(size) &&
    size >= 0
  );
};

async function uploadableBooking(
  id: string,
  repositories: Repositories,
): Promise<UploadResult<BookingDocument>> {
  const found = await repositories.bookings.get(id);
  if (!found.ok) return fail("unavailable");
  if (found.value === null) return fail("not_found");
  if (!canUploadPhotos(found.value.status)) {
    return fail("booking_closed_to_uploads");
  }
  return { ok: true, value: found.value };
}

/**
 * Creates an `uploading` record for each accepted file and gives one write-only
 * link per file; a file of another type is skipped and named in the answer, the
 * rest still go (AC-009). There is no limit on the number or the size (AC-010).
 * Never throws.
 */
export async function startPhotoUpload(
  bookingId: string,
  files: unknown,
  context: UploadContext,
): Promise<UploadResult<readonly UploadStarted[]>> {
  try {
    if (!Array.isArray(files) || !files.every(isFileInput)) {
      return fail("invalid_input");
    }
    const booking = await uploadableBooking(bookingId, context.repositories);
    if (!booking.ok) return booking;

    const started: UploadStarted[] = [];
    for (const file of files) {
      if (!isAcceptedPhotoFile(file.name, file.type)) {
        started.push({ accepted: false, reason: "unsupported_type" });
        continue;
      }
      const photoId = context.newId();
      const url = await context.originals.issueUploadUrl(
        originalBlobName(bookingId, photoId),
        context.now,
      );
      if (!url.ok) return fail("unavailable");
      const at = context.now.toISOString();
      const stored = await context.repositories.photos.put(
        {
          id: photoId,
          type: "photo",
          bookingId,
          fileName: file.name,
          sizeBytes: file.size,
          contentType: file.type,
          state: "uploading",
          uploadedAt: at,
          updatedAt: at,
          version: 1,
        },
        null,
      );
      if (!stored.ok) return fail("unavailable");
      started.push({ accepted: true, photoId, uploadUrl: url.value });
    }
    return { ok: true, value: started };
  } catch {
    return fail("unavailable");
  }
}

async function loadPhoto(
  photoId: string,
  context: UploadContext,
): Promise<UploadResult<PhotoDocument>> {
  const found = await context.repositories.photos.get(photoId);
  if (!found.ok) return fail("unavailable");
  if (found.value === null) return fail("not_found");
  return { ok: true, value: found.value };
}

/** A new link for a photo still `uploading`, after a failed upload (AC-012). Never throws. */
export async function restartPhotoUpload(
  photoId: string,
  context: UploadContext,
): Promise<UploadResult<{ readonly uploadUrl: string }>> {
  try {
    const photo = await loadPhoto(photoId, context);
    if (!photo.ok) return photo;
    if (photo.value.state !== "uploading") return fail("not_uploading");
    const booking = await uploadableBooking(
      photo.value.bookingId,
      context.repositories,
    );
    if (!booking.ok) return booking;
    const url = await context.originals.issueUploadUrl(
      originalBlobName(photo.value.bookingId, photoId),
      context.now,
    );
    return url.ok
      ? { ok: true, value: { uploadUrl: url.value } }
      : fail("unavailable");
  } catch {
    return fail("unavailable");
  }
}

/**
 * The browser says the upload is finished (AC-013): the blob must exist with
 * the size sent. Then the photo becomes `processing`, the preview job is
 * queued once (a second report finds the photo no longer `uploading`, AC-015)
 * and the first original moves the booking to `in_editing` (AC-014). Never throws.
 */
export async function completePhotoUpload(
  photoId: string,
  context: UploadContext,
): Promise<UploadResult<null>> {
  try {
    const { repositories, now } = context;
    const loaded = await loadPhoto(photoId, context);
    if (!loaded.ok) return loaded;
    const photo = loaded.value;
    const booking = await uploadableBooking(photo.bookingId, repositories);
    if (photo.state !== "uploading") {
      // A repeated report: already confirmed. Only the booking move may be
      // left over, when the first report failed after queuing (AC-014).
      return booking.ok && booking.value.status === "confirmed"
        ? await startEditing(booking.value, context)
        : { ok: true, value: null };
    }
    if (!booking.ok) return booking;

    const name = originalBlobName(photo.bookingId, photoId);
    const stat = await context.originals.stat(name);
    if (!stat.ok) {
      return fail(
        stat.error === "not_found" ? "original_missing" : "unavailable",
      );
    }
    if (stat.value.size !== photo.sizeBytes) return fail("original_missing");

    const processing: PhotoDocument = {
      ...photo,
      state: "processing",
      updatedAt: now.toISOString(),
      version: photo.version + 1,
    };
    const moved = await repositories.photos.put(processing, photo.version);
    if (!moved.ok) {
      // Another report of the same upload won; it queues the job.
      return moved.error.code === "conflict"
        ? { ok: true, value: null }
        : fail("unavailable");
    }
    const queued = await context.queue.enqueue(photo.bookingId, photoId);
    if (!queued.ok) {
      // Back to `uploading` so that the browser's next report queues again.
      await repositories.photos.put(
        {
          ...photo,
          updatedAt: now.toISOString(),
          version: processing.version + 1,
        },
        processing.version,
      );
      return fail("unavailable");
    }
    return await startEditing(booking.value, context);
  } catch {
    return fail("unavailable");
  }
}

// The first original: confirmed -> in_editing, stored only while the booking is
// still `confirmed`, so two uploads finishing together move it once (AC-014).
async function startEditing(
  booking: BookingDocument,
  context: UploadContext,
): Promise<UploadResult<null>> {
  if (booking.status === "in_editing") return { ok: true, value: null };
  const next = bookingAfterUpload(bookingEntity(booking), context.now);
  if (!next.ok) return fail("booking_closed_to_uploads");
  const stored = await context.repositories.bookings.putIfStatus(
    {
      ...booking,
      status: next.value.status,
      updatedAt: context.now.toISOString(),
    },
    booking.status,
  );
  if (stored.ok) return { ok: true, value: null };
  if (stored.error.code !== "conflict") return fail("unavailable");
  // Another upload moved it first; fine when it is now `in_editing`.
  const again = await context.repositories.bookings.get(booking.id);
  return again.ok && again.value?.status === "in_editing"
    ? { ok: true, value: null }
    : fail("unavailable");
}
