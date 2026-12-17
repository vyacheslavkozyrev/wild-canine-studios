import {
  changeBooking,
  galleriesDue,
  type BookingDocument,
  type GalleryDocument,
  type OrderDocument,
} from "@wcs/core";
import { bookingEntity } from "../payments/booking-entity.js";
import type { BookingStorageDeleter } from "../photos/storage-delete.js";
import type { Repositories } from "../repositories/types.js";
import { closeDueGalleries } from "./close.js";

// The retention step of the daily gallery job (F-21 AC-030 to AC-037). A
// gallery past `deleteAfter` is closed first (if still open), then its files are
// deleted through the storage port, every photo record is marked deleted, the
// zip state is cleared, `photosDeletedAt` is set and the booking moves to
// `expired`. Booking, order, payment and photo records and the signed releases
// stay; the `agreements` store is never touched. Every step is idempotent and
// the order leaves a failed gallery retryable: the files go first, the gallery
// is stamped only after the photos are marked, and a booking not yet moved is
// finished by the next run. One failing gallery is counted and never stops the
// others. The result and the log carry counts and booking ids only.

const BY = "system";
const PAGE = 200;

export interface DeleteExpiredContext {
  readonly repositories: Repositories;
  readonly storage: BookingStorageDeleter;
  readonly now: Date;
  /** Receives counts and booking ids only. */
  readonly log?: (entry: DeleteExpiredLogEntry) => void;
}

export type DeleteExpiredLogEntry =
  | { readonly event: "deleted"; readonly bookingId: string }
  | { readonly event: "failed"; readonly bookingId: string }
  | { readonly event: "list_failed" }
  | { readonly event: "finished"; readonly counts: DeleteExpiredCounts };

export interface DeleteExpiredCounts {
  readonly deleted: number;
  /** Moved by another run meanwhile. */
  readonly skipped: number;
  readonly failed: number;
}

export interface DeleteExpiredResult extends DeleteExpiredCounts {
  readonly failedIds: readonly string[];
  /** False when the galleries could not be listed. */
  readonly listed: boolean;
}

type Outcome = "deleted" | "skipped" | "failed";

async function markPhotos(
  repositories: Repositories,
  bookingId: string,
  at: string,
): Promise<boolean> {
  for (let offset = 0; ; offset += PAGE) {
    const page = await repositories.photos.listByBooking(bookingId, {
      offset,
      limit: PAGE,
    });
    if (!page.ok) return false;
    for (const photo of page.value.photos) {
      const marked = await repositories.photos.markDeleted(photo.id, at);
      if (!marked.ok) return false;
    }
    if (offset + PAGE >= page.value.total) return true;
  }
}

async function clearZip(
  repositories: Repositories,
  bookingId: string,
  at: string,
): Promise<boolean> {
  const found = await repositories.orders.getByBooking(bookingId);
  if (!found.ok) return false;
  const order: OrderDocument | null = found.value;
  if (order?.delivery === undefined || order.delivery.zipState === "none") {
    return true;
  }
  const { emailState, emailReason, emailSentAt } = order.delivery;
  const stored = await repositories.orders.put(
    {
      ...order,
      delivery: { zipState: "none", emailState, emailReason, emailSentAt },
      updatedAt: at,
      version: order.version + 1,
    },
    order.version,
  );
  // A conflict means the order moved; the next run clears the zip again.
  return stored.ok;
}

async function expireBooking(
  repositories: Repositories,
  document: BookingDocument,
  now: Date,
): Promise<Outcome> {
  const changed = changeBooking({
    booking: bookingEntity(document),
    event: "deleteStorage",
    actor: "system",
    now,
  });
  if (!changed.ok) return "skipped";
  const moved = await repositories.bookings.putIfStatus(
    {
      ...document,
      status: changed.value.booking.status,
      updatedAt: now.toISOString(),
    },
    document.status,
  );
  if (!moved.ok) return moved.error.code === "conflict" ? "skipped" : "failed";
  return "deleted";
}

async function deleteOne(
  gallery: GalleryDocument,
  context: DeleteExpiredContext,
): Promise<Outcome> {
  const { repositories, storage, now } = context;
  const at = now.toISOString();
  const found = await repositories.bookings.get(gallery.bookingId);
  if (!found.ok || found.value === null) return "failed";
  const document = found.value;

  if (gallery.photosDeletedAt === undefined) {
    const removed = await storage.deleteBooking(gallery.bookingId);
    if (!removed.ok) return "failed";
    if (!(await markPhotos(repositories, gallery.bookingId, at))) {
      return "failed";
    }
    if (!(await clearZip(repositories, gallery.bookingId, at))) {
      return "failed";
    }
    const stored = await repositories.galleries.put(
      {
        ...gallery,
        photosDeletedAt: at,
        history: [...gallery.history, { kind: "photos_deleted", by: BY, at }],
        updatedAt: at,
        version: gallery.version + 1,
      },
      gallery.version,
    );
    if (!stored.ok)
      return stored.error.code === "conflict" ? "skipped" : "failed";
  }
  return expireBooking(repositories, document, now);
}

/** Deletes the files of every gallery past `deleteAfter` at `context.now`. Never throws. */
export async function deleteExpiredGalleries(
  context: DeleteExpiredContext,
): Promise<DeleteExpiredResult> {
  const log = (entry: DeleteExpiredLogEntry) => {
    try {
      context.log?.(entry);
    } catch {
      // A failing log callback never stops the job.
    }
  };
  const { repositories, now } = context;
  try {
    // A gallery still open past `deleteAfter` is closed first (AC-030).
    await closeDueGalleries({ repositories, now });
  } catch {
    // The listing below reports what could not be read.
  }

  let galleries: readonly GalleryDocument[] = [];
  let bookings = new Map<string, BookingDocument>();
  let listed = true;
  try {
    const foundGalleries = await repositories.galleries.list();
    const foundBookings = await repositories.bookings.list();
    if (foundGalleries.ok && foundBookings.ok) {
      galleries = foundGalleries.value;
      bookings = new Map(foundBookings.value.map((b) => [b.id, b]));
    } else {
      listed = false;
    }
  } catch {
    listed = false;
  }
  if (!listed) log({ event: "list_failed" });

  let deleted = 0;
  let skipped = 0;
  const failedIds: string[] = [];
  for (const gallery of galleries) {
    const booking = bookings.get(gallery.bookingId);
    if (booking === undefined) continue;
    let outcome: Outcome;
    try {
      const pastEnd = now.getTime() >= new Date(gallery.deleteAfter).getTime();
      // Stamped but not yet expired: a run that stopped midway (AC-034).
      const unfinished =
        gallery.photosDeletedAt !== undefined &&
        booking.status === "closed" &&
        pastEnd;
      const due = galleriesDue(
        [
          {
            gallery: {
              id: gallery.id,
              bookingId: gallery.bookingId,
              publishedAt: new Date(gallery.publishedAt),
              closesAt: new Date(gallery.closesAt),
              deleteAfter: new Date(gallery.deleteAfter),
              ...(gallery.reopenedUntil !== undefined && {
                reopenedUntil: new Date(gallery.reopenedUntil),
              }),
            },
            status: booking.status,
          },
        ],
        now,
      );
      if (!due.ok) {
        outcome = "failed";
      } else if (due.value.toDelete.length === 0 && !unfinished) {
        continue;
      } else if (booking.status !== "closed") {
        // Not closed yet (the close step failed): retried next run.
        outcome = "failed";
      } else {
        outcome = await deleteOne(gallery, context);
      }
    } catch {
      outcome = "failed";
    }
    if (outcome === "deleted") {
      deleted += 1;
      log({ event: "deleted", bookingId: gallery.bookingId });
    } else if (outcome === "skipped") {
      skipped += 1;
    } else {
      failedIds.push(gallery.bookingId);
      log({ event: "failed", bookingId: gallery.bookingId });
    }
  }
  const counts: DeleteExpiredCounts = {
    deleted,
    skipped,
    failed: failedIds.length,
  };
  log({ event: "finished", counts });
  return { ...counts, failedIds, listed };
}
