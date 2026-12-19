import { studioDateOf, studioInstant, type CalendarDate } from "./calendar.js";
import type { Booking, Instant } from "./entities.js";

// The sessions of the admin Sessions page (F-34). Time is always passed in;
// nothing here reads the clock.

/** A month of the page, `YYYY-MM`. */
export type SessionMonth = string;

/** The fields a booking needs to be a session. */
export type SessionSource = Pick<Booking, "status" | "agreedTime">;

/** One Chicago day with its sessions in order of time. */
export interface SessionDay<T> {
  readonly date: CalendarDate;
  readonly sessions: T[];
}

const MONTH = /^(\d{4})-(\d{2})$/;
const FIRST_YEAR = 2020;
const LAST_YEAR = 2099;

function parseMonth(
  value: string,
): { year: number; month: number } | undefined {
  const match = MONTH.exec(value);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < FIRST_YEAR || year > LAST_YEAR || month < 1 || month > 12) {
    return undefined;
  }
  return { year, month };
}

function format(year: number, month: number): SessionMonth {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

/** A session is an approved booking (deposit paid or not) with an agreed time. */
export function isSession<T extends SessionSource>(
  booking: T,
): booking is T & { readonly agreedTime: Instant } {
  return (
    (booking.status === "awaiting_deposit" || booking.status === "confirmed") &&
    booking.agreedTime !== undefined
  );
}

/**
 * The month asked for (`YYYY-MM`, 2020-01 to 2099-12); anything else is the
 * current Chicago month at `now`.
 */
export function sessionMonth(value: unknown, now: Instant): SessionMonth {
  if (typeof value === "string" && parseMonth(value)) return value;
  const today = studioDateOf(now);
  return today.ok ? today.value.slice(0, 7) : format(FIRST_YEAR, 1);
}

/** The months before and after `month`; December moves to January of the next year. */
export function neighbourMonths(month: SessionMonth): {
  previous: SessionMonth;
  next: SessionMonth;
} {
  const parsed = parseMonth(month) ?? { year: FIRST_YEAR, month: 1 };
  const { year, month: m } = parsed;
  return {
    previous: m === 1 ? format(year - 1, 12) : format(year, m - 1),
    next: m === 12 ? format(year + 1, 1) : format(year, m + 1),
  };
}

function monthStart(month: SessionMonth): number | undefined {
  const instant = studioInstant(`${month}-01`, "00:00");
  return instant.ok ? instant.value.getTime() : undefined;
}

/**
 * The sessions whose agreed time is in the Chicago `month`: the first moment
 * of the month is in, the first moment of the next month is out.
 */
export function sessionsOfMonth<T extends SessionSource>(
  bookings: readonly T[],
  month: SessionMonth,
): (T & { readonly agreedTime: Instant })[] {
  const from = monthStart(month);
  const to = monthStart(neighbourMonths(month).next);
  if (from === undefined || to === undefined) return [];
  return bookings.filter(isSession).filter((booking) => {
    const time = booking.agreedTime.getTime();
    return time >= from && time < to;
  });
}

/** The sessions by Chicago day, days in order, each day by time; no empty days. */
export function groupByStudioDay<T extends { readonly agreedTime: Instant }>(
  sessions: readonly T[],
): SessionDay<T>[] {
  const days = new Map<CalendarDate, T[]>();
  for (const session of [...sessions].sort(
    (a, b) => a.agreedTime.getTime() - b.agreedTime.getTime(),
  )) {
    const date = studioDateOf(session.agreedTime);
    if (!date.ok) continue;
    const list = days.get(date.value) ?? [];
    list.push(session);
    days.set(date.value, list);
  }
  return [...days.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([date, list]) => ({ date, sessions: list }));
}
