import {
  canRemovePhotos,
  originalBlobName,
  photoRetryAllowed,
  previewBlobName,
  type PhotoDocument,
} from "@wcs/core";
import type { Repositories } from "../repositories/types.js";
import type { OriginalStore } from "./original-store.js";
import type { PreviewQueue } from "./preview-queue.js";
import type { PreviewStore } from "./preview-store.js";

// Retrying a failed preview and removing one photo (F-17 AC-033, AC-038 to
// AC-041, AC-043). The route that calls these admits only the admin. There is
// no bulk form: each call takes one photo id. Nothing here logs, and no error
// carries a file name, a link or a value.

export type PhotoChangeErrorCode =
  "not_found" | "retry_not_allowed" | "gallery_published" | "unavailable";

export interface PhotoChangeContext {
  readonly repositories: Repositories;
  readonly originals: Pick<OriginalStore, "delete">;
  readonly previews: Pick<PreviewStore, "delete">;
  readonly queue: PreviewQueue;
  readonly now: Date;
}

export type PhotoChangeResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly error: PhotoChangeErrorCode };

const fail = (error: PhotoChangeErrorCode) => ({ ok: false, error }) as const;

async function loadPhoto(
  photoId: string,
  repositories: Repositories,
): Promise<
  | { readonly ok: true; readonly photo: PhotoDocument }
  | { readonly ok: false; readonly error: PhotoChangeErrorCode }
> {
  const found = await repositories.photos.get(photoId);
  if (!found.ok) return fail("unavailable");
  if (found.value === null) return fail("not_found");
  return { ok: true, photo: found.value };
}

/**
 * Queues the preview again for a photo whose preview failed (AC-033). A photo
 * that is no image, or is in another state, is refused. If the queue cannot be
 * reached the photo goes back to `failed`. Never throws.
 */
export async function retryPhotoPreview(
  photoId: string,
  context: PhotoChangeContext,
): Promise<PhotoChangeResult> {
  try {
    const loaded = await loadPhoto(photoId, context.repositories);
    if (!loaded.ok) return loaded;
    const { photo } = loaded;
    if (!photoRetryAllowed(photo)) return fail("retry_not_allowed");

    const processing: PhotoDocument = {
      ...photo,
      state: "processing",
      failureReason: undefined,
      updatedAt: context.now.toISOString(),
      version: photo.version + 1,
    };
    const moved = await context.repositories.photos.put(
      processing,
      photo.version,
    );
    // Another retry won the race: it queues the job.
    if (!moved.ok) {
      return moved.error.code === "conflict"
        ? { ok: true }
        : fail("unavailable");
    }
    const queued = await context.queue.enqueue(photo.bookingId, photoId);
    if (!queued.ok) {
      await context.repositories.photos.put(
        {
          ...photo,
          updatedAt: context.now.toISOString(),
          version: processing.version + 1,
        },
        processing.version,
      );
      return fail("unavailable");
    }
    return { ok: true };
  } catch {
    return fail("unavailable");
  }
}

/**
 * Removes one photo while the gallery is unpublished (AC-041): the original,
 * then the preview (a blob already gone is fine, AC-038), then the record. A
 * blob error keeps the record so Remove can be tried again (AC-039). A photo
 * still `processing` may be removed (AC-040). Never throws.
 */
export async function removePhoto(
  photoId: string,
  context: PhotoChangeContext,
): Promise<PhotoChangeResult> {
  try {
    const loaded = await loadPhoto(photoId, context.repositories);
    if (!loaded.ok) return loaded;
    const { photo } = loaded;

    const booking = await context.repositories.bookings.get(photo.bookingId);
    if (!booking.ok) return fail("unavailable");
    if (booking.value === null) return fail("not_found");
    if (!canRemovePhotos(booking.value.status)) {
      return fail("gallery_published");
    }

    const original = await context.originals.delete(
      originalBlobName(photo.bookingId, photoId),
    );
    if (!original.ok) return fail("unavailable");
    const preview = await context.previews.delete(
      previewBlobName(photo.bookingId, photoId),
    );
    if (!preview.ok) return fail("unavailable");

    const removed = await context.repositories.photos.delete(photoId);
    return removed.ok ? { ok: true } : fail("unavailable");
  } catch {
    return fail("unavailable");
  }
}
