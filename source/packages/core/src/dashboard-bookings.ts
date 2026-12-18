import { addDays, endOfStudioDay, studioDateOf } from "./calendar.js";
import { BOOKING_STATUSES } from "./booking-state.js";
import type { Booking, BookingStatus, Instant } from "./entities.js";

// The booking panels of the admin dashboard (F-23). Time is always passed
// in; nothing here reads the clock.

/** The number of rows a dashboard panel shows before "and N more" (F-23 D8). */
export const DASHBOARD_ROW_LIMIT = 10;

/** The days ahead the upcoming sessions panel looks (F-23 D8). */
export const UPCOMING_SESSION_DAYS = 14;

/** One count per state of the state machine, zeros included. */
export function bookingStateCounts(
  bookings: readonly Pick<Booking, "status">[],
): Record<BookingStatus, number> {
  const counts = Object.fromEntries(
    BOOKING_STATUSES.map((status) => [status, 0]),
  ) as Record<BookingStatus, number>;
  for (const booking of bookings) counts[booking.status] += 1;
  return counts;
}

/** The requested bookings, the oldest request first. */
export function requestsToAnswer<
  T extends Pick<Booking, "status"> & { readonly createdAt: Instant },
>(bookings: readonly T[]): T[] {
  return bookings
    .filter((booking) => booking.status === "requested")
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

/**
 * The confirmed bookings whose agreed time is from `now` to the end of the
 * Chicago day 14 days ahead, soonest first.
 */
export function upcomingSessions<
  T extends Pick<Booking, "status" | "agreedTime">,
>(bookings: readonly T[], now: Instant): T[] {
  const today = studioDateOf(now);
  if (!today.ok) return [];
  const last = addDays(today.value, UPCOMING_SESSION_DAYS);
  if (!last.ok) return [];
  const end = endOfStudioDay(last.value);
  if (!end.ok) return [];
  const from = now.getTime();
  const to = end.value.getTime();
  return bookings
    .filter((booking) => {
      const time = booking.agreedTime?.getTime();
      return (
        booking.status === "confirmed" &&
        time !== undefined &&
        time >= from &&
        time <= to
      );
    })
    .sort(
      (a, b) => (a.agreedTime?.getTime() ?? 0) - (b.agreedTime?.getTime() ?? 0),
    );
}

/** The first `limit` rows and how many more there are. */
export function limitRows<T>(
  rows: readonly T[],
  limit: number = DASHBOARD_ROW_LIMIT,
): { readonly rows: T[]; readonly more: number } {
  return {
    rows: rows.slice(0, limit),
    more: Math.max(0, rows.length - limit),
  };
}
