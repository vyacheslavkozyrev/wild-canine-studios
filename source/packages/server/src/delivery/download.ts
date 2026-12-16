import {
  canDownload,
  deliveredPhotoIds,
  originalBlobName,
  orderZipState,
  studioDateOf,
  zipDownloadName,
  type GalleryDocument,
} from "@wcs/core";
import type { Repositories } from "../repositories/types.js";
import { galleryIsOpen } from "../gallery/open.js";
import { linkSecretOf } from "../gallery/publish.js";
import { hashSecret } from "../gallery/secrets.js";
import { readUnlock } from "../gallery/unlock-cookie.js";
import { zipBlobName, type DeliveryStore } from "./store.js";

// The client's downloads (F-20 AC-001 to AC-011, AC-020, AC-021, AC-032, AC-033, AC-035).
// Each call checks, in this order: the link (unknown is `not_found`), the close date
// (`closed`, as the gallery view does), the unlocked cookie (`locked`), the paid order
// (`not_paid`), and then the delivered list. The answer is a short-lived read link from the
// delivery store; the link, a file name and the token are never logged and never stored. An
// original that is missing is `photo_missing` (AC-009), one that cannot be linked for another reason
// is `unavailable`, and the page stays usable.

export type DownloadRefusal =
  | "locked"
  | "not_paid"
  | "closed"
  | "not_found"
  | "photo_missing"
  | "unavailable";

export type DownloadResult =
  | { readonly kind: "link"; readonly url: string }
  | { readonly kind: DownloadRefusal };

export interface DownloadContext {
  readonly repositories: Repositories;
  readonly store: Pick<DeliveryStore, "originalReadLink" | "zipReadLink">;
  /** The secret the cookie is signed with; defaults to `GALLERY_COOKIE_SECRET`. */
  readonly linkSecret?: string | undefined;
}

const refuse = (kind: DownloadRefusal): DownloadResult => ({ kind });

type Reopenable = GalleryDocument & { readonly reopenedUntil?: string };

/** The gallery's dates in the shape `core` reads. */
export function galleryDatesOf(gallery: GalleryDocument) {
  const { reopenedUntil } = gallery as Reopenable;
  return {
    publishedAt: new Date(gallery.publishedAt),
    closesAt: new Date(gallery.closesAt),
    deleteAfter: new Date(gallery.deleteAfter),
    ...(reopenedUntil === undefined
      ? {}
      : { reopenedUntil: new Date(reopenedUntil) }),
  };
}

/** The checks both downloads share; gives the booking, gallery and order to use, or a refusal. */
async function gate(
  token: string,
  cookie: string | undefined,
  now: Date,
  context: DownloadContext,
) {
  const { repositories } = context;
  const secret = linkSecretOf(context);
  if (secret === undefined) return refuse("unavailable");
  const found = await repositories.galleries.getByLinkTokenHash(
    hashSecret(token),
  );
  if (!found.ok) return refuse("unavailable");
  const gallery = found.value;
  if (gallery === null) return refuse("not_found");
  const booking = await repositories.bookings.get(gallery.bookingId);
  if (!booking.ok) return refuse("unavailable");
  const document = booking.value;
  if (document === null) return refuse("not_found");
  if (!galleryIsOpen(gallery, document, now)) return refuse("closed");
  const unlocked = readUnlock(
    cookie,
    secret,
    { bookingId: gallery.bookingId, passwordVersion: gallery.passwordVersion },
    now,
  );
  if (!unlocked) return refuse("locked");
  const stored = await repositories.orders.getByBooking(gallery.bookingId);
  if (!stored.ok) return refuse("unavailable");
  const order = stored.value;
  if (order === null) return refuse("not_paid");
  const decision = canDownload(
    order,
    galleryDatesOf(gallery),
    document.status,
    now,
  );
  if (decision === "not_paid") return refuse("not_paid");
  if (decision === "gallery_closed") return refuse("closed");
  return { gallery, document, order } as const;
}

/** A read link for one delivered original, named as the client uploaded it (AC-001, AC-002). */
export async function downloadPhoto(
  token: string,
  cookie: string | undefined,
  photoId: string,
  now: Date,
  context: DownloadContext,
): Promise<DownloadResult> {
  try {
    const passed = await gate(token, cookie, now, context);
    if ("kind" in passed) return passed;
    const { gallery, order } = passed;
    if (!deliveredPhotoIds(order).includes(photoId)) return refuse("not_found");
    const photo = await context.repositories.photos.get(photoId);
    if (!photo.ok) return refuse("unavailable");
    if (
      photo.value === null ||
      photo.value.bookingId !== gallery.bookingId ||
      photo.value.state !== "ready"
    )
      return refuse("not_found");
    const link = await context.store.originalReadLink(
      originalBlobName(gallery.bookingId, photoId),
      photo.value.fileName,
      now,
    );
    if (link.ok) return { kind: "link", url: link.value };
    return refuse(link.error === "not_found" ? "photo_missing" : "unavailable");
  } catch {
    return refuse("unavailable");
  }
}

/** A read link for the finished zip; `unavailable` while it is not `ready` (AC-005, AC-011). */
export async function downloadZip(
  token: string,
  cookie: string | undefined,
  now: Date,
  context: DownloadContext,
): Promise<DownloadResult> {
  try {
    const passed = await gate(token, cookie, now, context);
    if ("kind" in passed) return passed;
    const { gallery, document, order } = passed;
    if (orderZipState(order) !== "ready") return refuse("unavailable");
    const date = studioDateOf(
      new Date(document.agreedTime ?? gallery.publishedAt),
    );
    if (!date.ok) return refuse("unavailable");
    const name = zipDownloadName(date.value);
    if (!name.ok) return refuse("unavailable");
    const link = await context.store.zipReadLink(
      zipBlobName(gallery.bookingId),
      name.value,
      now,
    );
    return link.ok ? { kind: "link", url: link.value } : refuse("unavailable");
  } catch {
    return refuse("unavailable");
  }
}
