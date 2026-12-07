import type { PortfolioPhotoDocument } from "@wcs/core";

/** Long edge of the thumbnail; the server makes it the same size (F-10). */
const THUMB_LONG_EDGE = 600;

export type PhotoImageSize = "web" | "thumb";

type PhotoImageFields = Pick<
  PortfolioPhotoDocument,
  "id" | "imageVersion" | "width" | "height"
>;

/** The image route's address of a photo's size, with its version (F-10 AC-008). */
export function photoImageUrl(
  photo: Pick<PhotoImageFields, "id" | "imageVersion">,
  size: PhotoImageSize,
): string {
  return `/api/portfolio/images/${encodeURIComponent(photo.id)}/${size}?v=${encodeURIComponent(photo.imageVersion)}`;
}

/** The pixel size of a photo's size: the thumbnail is never enlarged. */
export function photoImageSize(
  photo: Pick<PhotoImageFields, "width" | "height">,
  size: PhotoImageSize,
): { width: number; height: number } {
  if (size === "web") return { width: photo.width, height: photo.height };
  const scale = Math.min(
    1,
    THUMB_LONG_EDGE / Math.max(photo.width, photo.height),
  );
  return {
    width: Math.max(1, Math.round(photo.width * scale)),
    height: Math.max(1, Math.round(photo.height * scale)),
  };
}

/**
 * The admin image route's address of a photo's size, with its version (F-10
 * AC-018): it serves unpublished photos too, to the signed-in admin only.
 */
export function adminPhotoImageUrl(
  photo: Pick<PhotoImageFields, "id" | "imageVersion">,
  size: PhotoImageSize,
): string {
  return `/api/admin/portfolio/${encodeURIComponent(photo.id)}/image/${size}?v=${encodeURIComponent(photo.imageVersion)}`;
}
