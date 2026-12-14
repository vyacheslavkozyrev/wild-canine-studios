import { previewBlobName } from "@wcs/core";
import type { PreviewStore } from "../photos/preview-store.js";
import type { Repositories } from "../repositories/types.js";
import { galleryIsOpen } from "./open.js";
import { linkSecretOf } from "./publish.js";
import { hashSecret } from "./secrets.js";
import { readUnlock } from "./unlock-cookie.js";

// The bytes of one watermarked preview for an unlocked gallery (F-18 AC-011, AC-029). The
// web route proxies them, so no storage link reaches the browser. Only the preview blob is
// read, never an original. Every failure but a storage fault is the one `not_found`: an
// unknown link, a locked or closed gallery, a photo of another booking, a photo not ready.
// Nothing here logs.

export type GalleryPreviewResult =
  | { readonly kind: "image"; readonly bytes: Uint8Array }
  | { readonly kind: "not_found" }
  | { readonly kind: "unavailable" };

export interface GalleryPreviewContext {
  readonly repositories: Repositories;
  readonly previews: Pick<PreviewStore, "get">;
  readonly linkSecret?: string | undefined;
}

const notFound = { kind: "not_found" } as const;

/** The preview of `photoId` for the gallery of `token`, if the cookie unlocks it at `now`. */
export async function galleryPreview(
  token: string,
  cookie: string | undefined,
  photoId: string,
  now: Date,
  context: GalleryPreviewContext,
): Promise<GalleryPreviewResult> {
  const { repositories, previews } = context;
  try {
    const secret = linkSecretOf(context);
    if (secret === undefined) return { kind: "unavailable" };
    const found = await repositories.galleries.getByLinkTokenHash(
      hashSecret(token),
    );
    if (!found.ok) return { kind: "unavailable" };
    const gallery = found.value;
    if (gallery === null) return notFound;
    const booking = await repositories.bookings.get(gallery.bookingId);
    if (!booking.ok) return { kind: "unavailable" };
    if (booking.value === null) return notFound;
    if (!galleryIsOpen(gallery, booking.value, now)) return notFound;
    const unlocked = readUnlock(
      cookie,
      secret,
      {
        bookingId: gallery.bookingId,
        passwordVersion: gallery.passwordVersion,
      },
      now,
    );
    if (!unlocked) return notFound;

    if (!/^[A-Za-z0-9_-]+$/.test(photoId)) return notFound;
    const photo = await repositories.photos.get(photoId);
    if (!photo.ok) return { kind: "unavailable" };
    if (
      photo.value === null ||
      photo.value.bookingId !== gallery.bookingId ||
      photo.value.state !== "ready"
    )
      return notFound;
    const bytes = await previews.get(
      previewBlobName(gallery.bookingId, photo.value.id),
    );
    if (!bytes.ok)
      return bytes.error === "not_found" ? notFound : { kind: "unavailable" };
    return { kind: "image", bytes: bytes.value };
  } catch {
    return { kind: "unavailable" };
  }
}
