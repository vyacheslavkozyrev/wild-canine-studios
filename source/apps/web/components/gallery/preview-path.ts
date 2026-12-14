/** The address of a photo's preview: the cookie-checked route, never a blob link. */
export function previewPath(
  locale: string,
  token: string,
  photoId: string,
): string {
  const prefix = locale === "en" ? "" : `/${locale}`;
  return `${prefix}/gallery/${encodeURIComponent(token)}/photos/${encodeURIComponent(photoId)}/preview`;
}

/** What the grid and the viewer need of a photo (a part of the server's `GalleryPhoto`,
 * declared here because a client file never imports `@wcs/server`). */
export interface GridPhoto {
  readonly id: string;
  readonly width?: number;
  readonly height?: number;
}
