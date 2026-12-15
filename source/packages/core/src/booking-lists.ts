import type { Booking, BookingStatus, Instant } from "./entities.js";

// The lists of bookings (F-16): the filter groups of the admin list, its
// default order, the overdue mark and the selection the expiry job works on.
// Time is always passed in; nothing here reads the clock.

/** What the lists need of a booking; `createdAt` comes from its document. */
export interface ListedBooking extends Pick<
  Booking,
  "status" | "depositDeadline"
> {
  readonly createdAt: Instant;
}

export const BOOKING_FILTERS = [
  "open",
  "requested",
  "awaiting_deposit",
  "confirmed",
  "in_progress",
  "declined",
  "cancelled",
  "all",
] as const;

export type BookingFilter = (typeof BOOKING_FILTERS)[number];

/** The default list: requested and awaiting the deposit. */
export const DEFAULT_BOOKING_FILTER: BookingFilter = "open";

const FILTER_STATUSES: Record<
  Exclude<BookingFilter, "all">,
  readonly BookingStatus[]
> = {
  open: ["requested", "awaiting_deposit"],
  requested: ["requested"],
  awaiting_deposit: ["awaiting_deposit"],
  confirmed: ["confirmed"],
  in_progress: ["in_editing", "gallery_open", "delivered", "closed", "expired"],
  declined: ["declined"],
  cancelled: ["cancelled_by_client", "cancelled_by_studio"],
};

/** Reads a filter from a link's query value; anything unknown is the default. */
export function parseBookingFilter(value: unknown): BookingFilter {
  return (
    BOOKING_FILTERS.find((filter) => filter === value) ?? DEFAULT_BOOKING_FILTER
  );
}

/** The statuses a filter shows; `undefined` means every status. */
export function filterStatuses(
  filter: BookingFilter,
): readonly BookingStatus[] | undefined {
  return filter === "all" ? undefined : FILTER_STATUSES[filter];
}

/** An awaiting-deposit booking whose deadline has passed. */
export function isOverdue(
  booking: Pick<Booking, "status" | "depositDeadline">,
  now: Instant,
): boolean {
  const deadline = booking.depositDeadline;
  return (
    booking.status === "awaiting_deposit" &&
    deadline !== undefined &&
    now.getTime() >= deadline.getTime()
  );
}

/** The bookings the expiry job declines (an unpaid deposit expires into `declined`), in deadline order. */
export function overdueDeposits<T extends ListedBooking>(
  bookings: readonly T[],
  now: Instant,
): T[] {
  return bookings
    .filter((booking) => isOverdue(booking, now))
    .sort(
      (a, b) =>
        (a.depositDeadline?.getTime() ?? 0) -
        (b.depositDeadline?.getTime() ?? 0),
    );
}

/** The bookings a filter shows, in the list's order. */
export function bookingFilter<T extends ListedBooking>(
  bookings: readonly T[],
  filter: BookingFilter,
): T[] {
  const statuses = filterStatuses(filter);
  const shown = statuses
    ? bookings.filter((booking) => statuses.includes(booking.status))
    : [...bookings];
  const group = (booking: T) =>
    booking.status === "requested" || booking.status === "awaiting_deposit"
      ? 0
      : 1;
  return shown.sort(
    (a, b) =>
      group(a) - group(b) || b.createdAt.getTime() - a.createdAt.getTime(),
  );
}
