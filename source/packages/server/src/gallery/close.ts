import {
  changeBooking,
  galleriesDue,
  type BookingDocument,
  type GalleryDocument,
  type GalleryToClose,
} from "@wcs/core";
import { bookingEntity } from "../payments/booking-entity.js";
import type { Repositories } from "../repositories/types.js";

// The closing step of the daily gallery job (F-21 AC-001, AC-003 to AC-005).
// `core` says which galleries are due; each booking goes through the state
// machine (`close`, or `closeAgain` after a restoring) and the gallery records
// `closedAt` and a history entry. Orders, photos and files are not touched. A
// run twice changes nothing the second time. One failing gallery is counted and
// never stops the others; the next run takes it up again. The result and the
// log carry counts and booking ids only.

const BY = "system";

export interface CloseGalleriesContext {
  readonly repositories: Repositories;
  readonly now: Date;
  /** Receives counts and booking ids only. */
  readonly log?: (entry: CloseGalleriesLogEntry) => void;
}

export type CloseGalleriesLogEntry =
  | { readonly event: "closed"; readonly bookingId: string }
  | { readonly event: "failed"; readonly bookingId: string }
  | { readonly event: "list_failed" }
  | { readonly event: "finished"; readonly counts: CloseGalleriesCounts };

export interface CloseGalleriesCounts {
  readonly closed: number;
  /** Closed or moved by another run meanwhile. */
  readonly skipped: number;
  readonly failed: number;
}

export interface CloseGalleriesResult extends CloseGalleriesCounts {
  readonly failedIds: readonly string[];
  /** False when the galleries could not be listed. */
  readonly listed: boolean;
}

type Outcome = "closed" | "skipped" | "failed";

async function closeOne(
  gallery: GalleryDocument,
  due: GalleryToClose,
  context: CloseGalleriesContext,
): Promise<Outcome> {
  const { repositories, now } = context;
  const found = await repositories.bookings.get(gallery.bookingId);
  if (!found.ok || found.value === null) return "failed";
  const document: BookingDocument = found.value;
  const changed = changeBooking({
    booking: bookingEntity(document),
    event: due.event,
    reopened: due.reopened,
    actor: "system",
    now,
  });
  if (!changed.ok) return "skipped";

  const at = now.toISOString();
  const end = gallery.reopenedUntil ?? gallery.closesAt;
  // A first attempt that stored the gallery but not the booking is not recorded twice.
  const recorded =
    gallery.closedAt !== undefined &&
    new Date(gallery.closedAt).getTime() >= new Date(end).getTime();
  if (!recorded) {
    const stored = await repositories.galleries.put(
      {
        ...gallery,
        closedAt: at,
        history: [...gallery.history, { kind: "closed", by: BY, at }],
        updatedAt: at,
        version: gallery.version + 1,
      },
      gallery.version,
    );
    if (!stored.ok)
      return stored.error.code === "conflict" ? "skipped" : "failed";
  }
  const moved = await repositories.bookings.putIfStatus(
    {
      ...document,
      status: changed.value.booking.status,
      // The state before closing, which a restoring payment returns to.
      ...(changed.value.booking.statusBeforeClose !== undefined && {
        statusBeforeClose: changed.value.booking.statusBeforeClose,
      }),
      updatedAt: at,
    },
    document.status,
  );
  if (!moved.ok) return moved.error.code === "conflict" ? "skipped" : "failed";
  return "closed";
}

/** Closes every gallery whose window has ended at `context.now`. Never throws. */
export async function closeDueGalleries(
  context: CloseGalleriesContext,
): Promise<CloseGalleriesResult> {
  const log = (entry: CloseGalleriesLogEntry) => {
    try {
      context.log?.(entry);
    } catch {
      // A failing log callback never stops the job.
    }
  };
  const { repositories, now } = context;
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

  let closed = 0;
  let skipped = 0;
  const failedIds: string[] = [];
  for (const gallery of galleries) {
    const booking = bookings.get(gallery.bookingId);
    if (booking === undefined) continue;
    let outcome: Outcome;
    try {
      // One gallery at a time, so a bad record never hides the others.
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
              ...(gallery.photosDeletedAt !== undefined && {
                photosDeletedAt: new Date(gallery.photosDeletedAt),
              }),
            },
            status: booking.status,
          },
        ],
        now,
      );
      if (!due.ok) {
        outcome = "failed";
      } else {
        const [one] = due.value.toClose;
        if (one === undefined) continue;
        outcome = await closeOne(gallery, one, context);
      }
    } catch {
      outcome = "failed";
    }
    if (outcome === "closed") {
      closed += 1;
      log({ event: "closed", bookingId: gallery.bookingId });
    } else if (outcome === "skipped") {
      skipped += 1;
    } else {
      failedIds.push(gallery.bookingId);
      log({ event: "failed", bookingId: gallery.bookingId });
    }
  }
  const counts: CloseGalleriesCounts = {
    closed,
    skipped,
    failed: failedIds.length,
  };
  log({ event: "finished", counts });
  return { ...counts, failedIds, listed };
}
