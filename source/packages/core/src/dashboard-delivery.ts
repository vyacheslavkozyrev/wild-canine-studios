import { studioDateOf } from "./calendar.js";
import type { CalendarDate } from "./calendar.js";
import type {
  Booking,
  Id,
  Instant,
  Order,
  SessionGallery,
} from "./entities.js";

// The delivery panels of the admin dashboard (F-23). Time is always passed
// in; nothing here reads the clock. Due dates are the stored ones.

/** A due date within this many days from today is "due soon" (F-23 AC-010). */
export const DUE_SOON_DAYS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface PhotoToDeliverRow {
  readonly bookingId: Id;
  readonly dueDate?: CalendarDate;
  readonly overdue: boolean;
  readonly dueSoon: boolean;
}

export type WaitingStage = "selecting" | "awaiting_payment";

export interface WaitingForClientRow {
  readonly bookingId: Id;
  readonly stage: WaitingStage;
  readonly daysSincePublished: number;
}

function dayNumber(date: CalendarDate): number | undefined {
  const ms = Date.parse(`${date}T00:00:00Z`);
  return Number.isNaN(ms) ? undefined : Math.round(ms / DAY_MS);
}

/**
 * The confirmed and in-editing bookings by their stored delivery due date,
 * earliest first; one without a stored date goes last. A date before today
 * (Chicago) is overdue, today up to three days ahead is due soon.
 */
export function photosToDeliver(
  bookings: readonly Pick<Booking, "id" | "status" | "deliveryDueDate">[],
  now: Instant,
): PhotoToDeliverRow[] {
  const today = studioDateOf(now);
  if (!today.ok) return [];
  const current = dayNumber(today.value);
  if (current === undefined) return [];
  const rows: PhotoToDeliverRow[] = [];
  for (const booking of bookings) {
    if (booking.status !== "confirmed" && booking.status !== "in_editing")
      continue;
    const due =
      booking.deliveryDueDate === undefined
        ? undefined
        : dayNumber(booking.deliveryDueDate);
    const days = due === undefined ? undefined : due - current;
    rows.push({
      bookingId: booking.id,
      ...(booking.deliveryDueDate !== undefined && due !== undefined
        ? { dueDate: booking.deliveryDueDate }
        : {}),
      overdue: days !== undefined && days < 0,
      dueSoon: days !== undefined && days >= 0 && days <= DUE_SOON_DAYS,
    });
  }
  return rows.sort((a, b) => {
    if (a.dueDate === b.dueDate) return 0;
    if (a.dueDate === undefined) return 1;
    if (b.dueDate === undefined) return -1;
    return a.dueDate < b.dueDate ? -1 : 1;
  });
}

/**
 * The open, published, not delivered galleries, split into selecting (no
 * order yet) and awaiting payment, with the Chicago days since publishing,
 * oldest first. A closed or delivered booking, an unpublished gallery and a
 * paid order never appear.
 */
export function waitingForClient(
  bookings: readonly Pick<Booking, "id" | "status">[],
  galleries: readonly Pick<
    SessionGallery,
    "bookingId" | "id" | "publishedAt"
  >[],
  orders: readonly Pick<Order, "galleryId" | "status">[],
  now: Instant,
): WaitingForClientRow[] {
  const today = studioDateOf(now);
  const current = today.ok ? dayNumber(today.value) : undefined;
  if (current === undefined) return [];
  const rows: (WaitingForClientRow & { readonly publishedMs: number })[] = [];
  for (const booking of bookings) {
    if (booking.status !== "gallery_open") continue;
    const gallery = galleries.find((g) => g.bookingId === booking.id);
    if (!gallery?.publishedAt) continue;
    const order = orders.find((o) => o.galleryId === gallery.id);
    if (order?.status === "paid") continue;
    const published = studioDateOf(gallery.publishedAt);
    const publishedDay = published.ok ? dayNumber(published.value) : undefined;
    if (publishedDay === undefined) continue;
    rows.push({
      bookingId: booking.id,
      stage:
        order?.status === "awaiting_payment" ? "awaiting_payment" : "selecting",
      daysSincePublished: Math.max(0, current - publishedDay),
      publishedMs: gallery.publishedAt.getTime(),
    });
  }
  return rows
    .sort((a, b) => a.publishedMs - b.publishedMs)
    .map((row) => ({
      bookingId: row.bookingId,
      stage: row.stage,
      daysSincePublished: row.daysSincePublished,
    }));
}
