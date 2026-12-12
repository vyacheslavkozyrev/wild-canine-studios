import {
  originalBlobName,
  previewBlobName,
  type PhotoFailureReason,
} from "@wcs/core";
import type { PhotoRepository } from "../repositories/types.js";
import type { OriginalStore } from "./original-store.js";
import type { PreviewStore } from "./preview-store.js";
import {
  renderPreview,
  type PreviewError,
  type WatermarkArtwork,
} from "./render-preview.js";

// The preview job (F-17 AC-023 to AC-026, AC-040): read the photo record and
// the original, write the watermarked preview at its derived name, mark the
// photo `ready`. Safe to repeat: the preview name comes from the ids, and a
// photo that is no longer `processing` is left alone. The original is only
// read, never written, moved or deleted. A failure throws a
// `MakePreviewError` so the queue retries; on the last try the photo becomes
// `failed` with a reason code. Logs hold ids, the state and a code only.

export type MakePreviewStep =
  "load_photo" | "read_original" | "render" | "write_preview" | "mark_ready";

export class MakePreviewError extends Error {
  readonly step: MakePreviewStep;
  constructor(step: MakePreviewStep) {
    super(`photo preview failed at ${step}`);
    this.name = "MakePreviewError";
    this.step = step;
  }
}

export interface PhotoPreviewLog {
  readonly bookingId: string;
  readonly photoId: string;
  readonly state: string;
  readonly code: string;
}

export interface MakePreviewDeps {
  readonly photos: PhotoRepository;
  readonly originals: Pick<OriginalStore, "read">;
  readonly previews: Pick<PreviewStore, "put" | "delete">;
  /** The watermark artwork, or `null` when it could not be read. */
  readonly artwork: WatermarkArtwork | null;
  readonly now: () => Date;
  readonly log: (entry: PhotoPreviewLog) => void;
}

export type MakePreviewResult = "ready" | "skipped" | "gone" | "failed";

const reasonOf: Record<PreviewError, PhotoFailureReason> = {
  artwork_missing: "artwork_missing",
  invalid_image: "not_an_image",
};

export async function makePhotoPreview(
  bookingId: string,
  photoId: string,
  deps: MakePreviewDeps,
  options: { readonly lastTry: boolean },
): Promise<MakePreviewResult> {
  const note = (state: string, code: string) =>
    deps.log({ bookingId, photoId, state, code });

  const found = await deps.photos.get(photoId);
  if (!found.ok) {
    note("unknown", "load_photo");
    throw new MakePreviewError("load_photo");
  }
  const photo = found.value;
  if (photo === null || photo.bookingId !== bookingId) {
    note("removed", "gone");
    return "gone";
  }
  if (photo.state !== "processing") {
    note(photo.state, "skipped");
    return "skipped";
  }

  const fail = async (
    step: MakePreviewStep,
    reason: PhotoFailureReason,
  ): Promise<never> => {
    note("processing", step);
    if (options.lastTry) {
      await deps.photos.put(
        {
          ...photo,
          state: "failed",
          failureReason: reason,
          updatedAt: deps.now().toISOString(),
          version: photo.version + 1,
        },
        photo.version,
      );
    }
    throw new MakePreviewError(step);
  };

  const original = await deps.originals.read(
    originalBlobName(bookingId, photoId),
  );
  if (!original.ok) {
    if (original.error === "not_found") {
      // The original is gone (the photo was removed): end quietly (AC-040).
      note("processing", "original_missing");
      return "gone";
    }
    return fail("read_original", "original_missing");
  }

  const rendered = await renderPreview(original.value, deps.artwork);
  if (!rendered.ok) return fail("render", reasonOf[rendered.error]);

  const name = previewBlobName(bookingId, photoId);
  const written = await deps.previews.put(name, rendered.bytes);
  if (!written.ok) return fail("write_preview", "preview_failed");

  const saved = await deps.photos.put(
    {
      ...photo,
      state: "ready",
      failureReason: undefined,
      previewWidth: rendered.width,
      previewHeight: rendered.height,
      previewBytes: rendered.bytes.byteLength,
      updatedAt: deps.now().toISOString(),
      version: photo.version + 1,
    },
    photo.version,
  );
  if (!saved.ok) {
    // The photo moved on while the preview was drawn. If it was removed, no
    // preview may stay behind (AC-040); otherwise the retry looks again.
    const again = await deps.photos.get(photoId);
    if (again.ok && again.value === null) {
      await deps.previews.delete(name);
      note("removed", "gone");
      return "gone";
    }
    return fail("mark_ready", "preview_failed");
  }
  note("ready", "ready");
  return "ready";
}
