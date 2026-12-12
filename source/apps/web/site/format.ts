import { isWholeCents } from "@wcs/core";

const THOUSANDS = /\B(?=(\d{3})+(?!\d))/g;

/** The dollars (with thousands commas) and the two cent digits of `cents`.
 * It only places the decimal point in the digits; it never computes a price. */
function dollarsAndCents(cents: number, caller: string): [string, string] {
  if (!isWholeCents(cents)) {
    throw new Error(
      `${caller}: ${String(cents)} is not a whole number of cents`,
    );
  }
  const digits = String(cents).padStart(3, "0");
  return [digits.slice(0, -2).replace(THOUSANDS, ","), digits.slice(-2)];
}

/**
 * Shows an amount of cents in US dollars, the same in both languages (F-06
 * AC-012): whole dollars without cents (`$100`), other amounts with two
 * decimals (`$12.50`). It only places the decimal point in the digits the
 * reader returned; it never computes a price.
 */
export function formatUsd(cents: number): string {
  const [dollars, rest] = dollarsAndCents(cents, "formatUsd");
  return rest === "00" ? `$${dollars}` : `$${dollars}.${rest}`;
}

/** Shows an amount of cents always with two decimals (`$175.00`), as the
 * admin area does (F-11 AC-004, screens 01 and 13). */
export function formatDollars(cents: number): string {
  const [dollars, rest] = dollarsAndCents(cents, "formatDollars");
  return `$${dollars}.${rest}`;
}

/** An amount of cents as a field of an admin form holds it (`1250.00`):
 * two decimals, no "$" and no commas, so it is saved again as typed
 * (F-11 AC-017, screens 01 and 13). */
export function dollarsText(cents: number): string {
  const [dollars, rest] = dollarsAndCents(cents, "dollarsText");
  return `${dollars.replaceAll(",", "")}.${rest}`;
}

const SHORT_DATE = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const MEDIUM_DATE = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function calendarDateAsUtc(date: string): Date {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/** A calendar date (`2026-12-05`) as the admin lists show it
 * (`Sat, Dec 5, 2026`); the day is read as given, never moved by a time
 * zone (F-12 AC-007). */
export function formatAdminDate(date: string): string {
  return SHORT_DATE.format(calendarDateAsUtc(date));
}

/** A calendar date without its weekday (`Dec 19, 2026`). */
export function formatAdminDay(date: string): string {
  return MEDIUM_DATE.format(calendarDateAsUtc(date));
}

const LONG_DATE = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const MONTH_DAY = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/** A calendar date with the weekday in full (`Saturday, Dec 5, 2026`), the
 * title of a holiday date's page (F-12 AC-008). */
export function formatAdminLongDate(date: string): string {
  return LONG_DATE.format(calendarDateAsUtc(date));
}

/** A calendar date as month and day (`Dec 5`), the page's breadcrumb. */
export function formatAdminMonthDay(date: string): string {
  return MONTH_DAY.format(calendarDateAsUtc(date));
}

/** A 24-hour time (`13:40`) as a slot shows it (`1:40 PM`). */
export function formatSlotTime(time: string): string {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  const hour = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
}

const CHICAGO_DAY = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "America/Chicago",
});

/** The day an instant falls on at the studio (Chicago), as the lists show a
 * date (`Dec 19, 2026`). */
export function formatAdminInstantDay(instant: string): string {
  return formatAdminDay(CHICAGO_DAY.format(new Date(instant)));
}

const CHICAGO_TIME = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Chicago",
});

/** An instant at the studio as the booking lists show it (`Dec 10, 4:12 PM`,
 * Chicago time). */
export function formatAdminDateTime(instant: string): string {
  return CHICAGO_TIME.format(new Date(instant));
}

/** The day an instant falls on at the studio as month and day (`Dec 10`). */
export function formatAdminInstantMonthDay(instant: string): string {
  return formatAdminMonthDay(CHICAGO_DAY.format(new Date(instant)));
}

const AGREED = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Chicago",
});

/** An agreed time at the studio as the page heading shows it
 * (`Sat, Jan 17, 1:00 PM`, Chicago time). */
export function formatAdminAgreedTime(instant: string): string {
  return AGREED.format(new Date(instant));
}

const CHICAGO_CLOCK = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Chicago",
});

/** An instant at the studio as a date with its year and the time
 * (`Sat, Jan 17, 2027 · 1:00 PM`). */
export function formatAdminInstantFull(instant: string): string {
  return `${formatAdminDate(CHICAGO_DAY.format(new Date(instant)))} · ${CHICAGO_CLOCK.format(new Date(instant))}`;
}

/** An instant at the studio as the approve panel's deadline note shows it
 * (`Mon, Dec 13, 2026, 4:30 PM`, Chicago time). */
export function formatAdminDeadline(instant: string): string {
  return `${formatAdminDate(CHICAGO_DAY.format(new Date(instant)))}, ${CHICAGO_CLOCK.format(new Date(instant))}`;
}
