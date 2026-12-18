import { STUDIO_TIME_ZONE } from "@wcs/core";

// Dates and money as the dashboard screens draw them. Dates are the studio's
// (Chicago) calendar; money is formatted here, never computed.

const shortDay = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: STUDIO_TIME_ZONE,
});

const sessionTime = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: STUDIO_TIME_ZONE,
});

const calendarDay = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/** "Dec 14" for a stored instant, in Chicago time. */
export function formatDay(instant: string | Date): string {
  return shortDay.format(new Date(instant));
}

/** "Sat Dec 19, 10:00 am" for a stored instant, in Chicago time. */
export function formatSession(instant: string | Date): string {
  return sessionTime
    .format(new Date(instant))
    .replace(/^(\w+), /, "$1 ")
    .replace(/\s?(AM|PM)$/, (_, half: string) => ` ${half.toLowerCase()}`);
}

/** "Dec 17" for a stored calendar day (`YYYY-MM-DD`). */
export function formatCalendarDay(day: string): string {
  return calendarDay.format(new Date(`${day}T00:00:00Z`));
}

/** Cents as dollars ($80.00); a refund is written with a minus sign. */
export function formatMoney(cents: number, refund = false): string {
  const text = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
  return refund && cents > 0 ? `−${text}` : text;
}
