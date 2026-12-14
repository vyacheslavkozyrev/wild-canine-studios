import type { PhotoDocument } from "@wcs/core";
import type { Repositories } from "../repositories/types.js";

const FETCH_SIZE = 500;

export async function allPhotos(
  bookingId: string,
  repositories: Repositories,
): Promise<readonly PhotoDocument[] | undefined> {
  const photos: PhotoDocument[] = [];
  for (;;) {
    const page = await repositories.photos.listByBooking(bookingId, {
      offset: photos.length,
      limit: FETCH_SIZE,
    });
    if (!page.ok) return undefined;
    photos.push(...page.value.photos);
    if (page.value.photos.length === 0 || photos.length >= page.value.total) {
      return photos;
    }
  }
}
