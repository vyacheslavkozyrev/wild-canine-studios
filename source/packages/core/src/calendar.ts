import { err, ok, type FieldPath, type Result } from "./result.js";

/** The studio's time zone; every calendar rule uses it (architecture.md §3). */
export const STUDIO_TIME_ZONE = "America/Chicago";

/** A calendar date in the studio's time zone, `YYYY-MM-DD`. */
export type CalendarDate = string;

const DAY_MS = 86_400_000;
/** Supported range: four-digit years, so every date fits `YYYY-MM-DD`. */
const FIRST_INSTANT_MS = Date.UTC(1000, 0, 2);
const LAST_DATE_MS = Date.UTC(9999, 11, 31);
const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_OF_DAY = /^([01]\d|2[0-3]):([0-5]\d)$/;

const studioParts = new Intl.DateTimeFormat("en-US", {
  timeZone: STUDIO_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** The studio's wall-clock time at `ms`, written as if it were UTC milliseconds. */
function studioWallClock(ms: number): number {
  const part: Record<string, number> = {};
  for (const { type, value } of studioParts.formatToParts(ms)) {
    if (type !== "literal") part[type] = Number(value);
  }
  return Date.UTC(
    part.year ?? 0,
    (part.month ?? 1) - 1,
    part.day ?? 1,
    part.hour ?? 0,
    part.minute ?? 0,
    part.second ?? 0,
    ms - Math.floor(ms / 1000) * 1000,
  );
}

function isValidTime(instant: Date): boolean {
  if (!(instant instanceof Date)) return false;
  const ms = instant.getTime();
  return ms >= FIRST_INSTANT_MS && ms <= LAST_DATE_MS;
}

function isDayCount(days: number): boolean {
  return Number.isSafeInteger(days) && days >= 0;
}

function toUtcMidnight(date: CalendarDate): number | undefined {
  const match = CALENDAR_DATE.exec(date);
  if (!match) return undefined;
  const [, y, m, d] = match.map(Number);
  const ms = Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1);
  return new Date(ms).toISOString().slice(0, 10) === date ? ms : undefined;
}

/** The instant whose Chicago wall-clock time is `wall` (as UTC milliseconds). */
function wallToInstant(wall: number): number {
  // The offset is read at a first guess and corrected once. A repeated hour
  // (fall back) gives its first occurrence; a skipped hour (spring forward)
  // matches neither guess and moves forward by the gap (02:30 → 03:30 CDT).
  const first = wall - (studioWallClock(wall) - wall);
  const second = wall - (studioWallClock(first) - first);
  return studioWallClock(second) === wall ? second : first;
}

function fromUtcMidnight(ms: number): CalendarDate {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The calendar date (Chicago) on which `instant` falls. */
export function studioDateOf(
  instant: Date,
  path?: FieldPath,
): Result<CalendarDate> {
  if (!isValidTime(instant)) return err("invalid_time", path);
  return ok(fromUtcMidnight(studioWallClock(instant.getTime())));
}

/** The calendar date `days` days after `date`. */
export function addDays(
  date: CalendarDate,
  days: number,
  path: { readonly date?: FieldPath; readonly days?: FieldPath } = {},
): Result<CalendarDate> {
  const start = toUtcMidnight(date);
  if (start === undefined) return err("invalid_date", path.date);
  if (!isDayCount(days)) return err("invalid_days", path.days);
  const later = start + days * DAY_MS;
  if (later > LAST_DATE_MS) return err("invalid_days", path.days);
  return ok(fromUtcMidnight(later));
}

/** The last instant of `date` in Chicago: 23:59:59.999 local time. */
export function endOfStudioDay(
  date: CalendarDate,
  path?: FieldPath,
): Result<Date> {
  const midnight = toUtcMidnight(date);
  if (midnight === undefined) return err("invalid_date", path);
  return ok(new Date(wallToInstant(midnight + DAY_MS - 1)));
}

/** The minutes after midnight of a `HH:MM` time of day. */
export function minutesOfDay(time: unknown, path?: FieldPath): Result<number> {
  const match = typeof time === "string" ? TIME_OF_DAY.exec(time) : null;
  if (!match) return err("invalid_time", path);
  return ok(Number(match[1]) * 60 + Number(match[2]));
}

/**
 * The instant at which the Chicago wall clock shows `time` on `date`: the first
 * one in a repeated hour, the time moved forward by an hour in a skipped one.
 */
export function studioInstant(
  date: CalendarDate,
  time: string,
  path: { readonly date?: FieldPath; readonly time?: FieldPath } = {},
): Result<Date> {
  const midnight = toUtcMidnight(date);
  if (midnight === undefined) return err("invalid_date", path.date);
  const minutes = minutesOfDay(time, path.time);
  if (!minutes.ok) return minutes;
  return ok(new Date(wallToInstant(midnight + minutes.value * 60_000)));
}

/** The end of the day (Chicago) `days` days after the calendar date of `instant`. */
export function endOfStudioDayAfter(
  instant: Date,
  days: number,
  path: { readonly instant?: FieldPath; readonly days?: FieldPath } = {},
): Result<Date> {
  const date = studioDateOf(instant, path.instant);
  if (!date.ok) return date;
  const later = addDays(date.value, days, { days: path.days });
  if (!later.ok) return later;
  return endOfStudioDay(later.value);
}
