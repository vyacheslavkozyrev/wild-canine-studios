import type { BookingStatus } from "./entities.js";
import type { PhotoCounts } from "./photo-documents.js";

export type PublishBlock =
  | { readonly reason: "not_in_editing" }
  | { readonly reason: "no_photos" }
  | {
      readonly reason: "photos_not_ready";
      readonly uploading: number;
      readonly processing: number;
      readonly failed: number;
      /** uploading + processing + failed: the number the button names. */
      readonly blocking: number;
    };

export type PublishDecision =
  { readonly ok: true } | { readonly ok: false; readonly block: PublishBlock };

/** F-18 D3: in editing, at least one photo, every photo ready. */
export function canPublishGallery(
  status: BookingStatus,
  counts: PhotoCounts,
): PublishDecision {
  if (status !== "in_editing")
    return { ok: false, block: { reason: "not_in_editing" } };
  if (counts.total < 1) return { ok: false, block: { reason: "no_photos" } };
  const blocking = counts.uploading + counts.processing + counts.failed;
  if (blocking > 0)
    return {
      ok: false,
      block: {
        reason: "photos_not_ready",
        uploading: counts.uploading,
        processing: counts.processing,
        failed: counts.failed,
        blocking,
      },
    };
  return { ok: true };
}
