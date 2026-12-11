import { addDays, studioDateOf, type CalendarDate } from "./calendar.js";
import { err, ok, type FieldPath, type Result } from "./result.js";

/** The times of day a client can prefer (F-14 D1). */
export const TIME_BANDS = [
  "morning",
  "midday",
  "afternoon",
  "golden_hour",
] as const;

export type TimeBand = (typeof TIME_BANDS)[number];

/** One preferred date (Chicago) and the time-of-day band. */
export interface PreferredChoice {
  readonly date: CalendarDate;
  readonly band: TimeBand;
}

export const MIN_PREFERRED_CHOICES = 1;
export const MAX_PREFERRED_CHOICES = 3;
/** The last day a choice may name, counted from today in Chicago. */
export const MAX_PREFERRED_DAYS_AHEAD = 180;

const DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

function isBand(value: unknown): value is TimeBand {
  return (TIME_BANDS as readonly unknown[]).includes(value);
}

/**
 * Checks the one to three date-and-band choices of a request. "Today" and the
 * 180-day limit are Chicago dates computed from `now`. The error carries the
 * field path and a stable code, never the submitted value.
 */
export function validatePreferredChoices(
  choices: unknown,
  now: Date,
  path: FieldPath = ["preferredChoices"],
): Result<readonly PreferredChoice[]> {
  if (!Array.isArray(choices)) return err("invalid_input", path);
  if (choices.length < MIN_PREFERRED_CHOICES) {
    return err("date_choice_required", path);
  }
  if (choices.length > MAX_PREFERRED_CHOICES) {
    return err("invalid_count", path);
  }
  const today = studioDateOf(now, path);
  if (!today.ok) return today;
  const last = addDays(today.value, MAX_PREFERRED_DAYS_AHEAD);
  if (!last.ok) return last;

  const seen = new Set<string>();
  const accepted: PreferredChoice[] = [];
  for (const [index, choice] of choices.entries()) {
    const item: unknown = choice;
    if (typeof item !== "object" || item === null) {
      return err("invalid_input", [...path, index]);
    }
    const { date, band } = item as { date?: unknown; band?: unknown };
    if (typeof date !== "string" || !DATE_SHAPE.test(date)) {
      return err("invalid_date", [...path, index, "date"]);
    }
    if (addDays(date, 0).ok === false) {
      return err("invalid_date", [...path, index, "date"]);
    }
    if (!isBand(band)) return err("invalid_input", [...path, index, "band"]);
    // Dates are `YYYY-MM-DD`, so string order is calendar order.
    if (date < today.value)
      return err("time_in_past", [...path, index, "date"]);
    if (date > last.value) return err("too_large", [...path, index, "date"]);
    const key = `${date} ${band}`;
    if (seen.has(key)) return err("invalid_input", [...path, index]);
    seen.add(key);
    accepted.push({ date, band });
  }
  return ok(accepted);
}
