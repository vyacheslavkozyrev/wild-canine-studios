import {
  createDeliveryZipQueue,
  readDelivery,
  readGalleryLifecycle,
  readInvitation,
  sessionPhotos,
} from "@wcs/server";
import { photoStores } from "../app/api/admin/photo-endpoint";
import { contentRepositories } from "./content";

// The admin's read of a session's Photos page (F-17 AC-001 to AC-004,
// AC-047), read fresh, never cached. Server code only. The page asks the read
// function through here, as the booking pages do (`admin-bookings.ts`).

/** The rows of one page of the list. */
export const PHOTO_PAGE_SIZE = 20;

/** One page of a session's photos, and whether the preview queue is set up. */
export async function storedSessionPhotos(
  bookingId: string,
  limit: number,
  offset = 0,
) {
  const stores = photoStores();
  const result = await sessionPhotos(
    bookingId,
    { offset, limit },
    {
      repositories: contentRepositories(),
      previews: stores.previews,
      now: new Date(),
    },
  );
  return { result, previewsConfigured: stores.queue.configured };
}

/** The delivery section of a paid booking (F-20 AC-023, AC-046); `null` while it has no paid order. */
export async function storedDelivery(bookingId: string) {
  return readDelivery(bookingId, {
    repositories: contentRepositories(),
    now: new Date(),
    zipQueue: createDeliveryZipQueue(process.env),
  });
}

/** The gallery lifecycle of a booking (F-21 AC-045, AC-046, AC-048); `null` while no gallery is published or the read fails. */
export async function storedLifecycle(bookingId: string) {
  const result = await readGalleryLifecycle(bookingId, {
    repositories: contentRepositories(),
  });
  return result.ok ? result.value : null;
}

/** The review invitation of a booking (F-22 AC-003, AC-005); `null` when the read fails. */
export async function storedInvitation(bookingId: string) {
  const result = await readInvitation(bookingId, contentRepositories());
  return result.ok ? result.value : null;
}
