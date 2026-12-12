import { studioDateOf, studioInstant, type TimeBand } from "@wcs/core";

// The agreed time of an approval (F-16 AC-007): the photographer types the
// date and time on the studio's wall clock (Chicago); the route takes an
// instant with an offset. The conversion is `core`'s `studioInstant`, which
// follows the daylight-saving changes. Used by the approve panel only.

/** Where each preferred band starts, the time the panel prefills. */
export const BAND_START: Readonly<Record<TimeBand, string>> = {
  morning: "09:00",
  midday: "12:00",
  afternoon: "15:00",
  golden_hour: "17:00",
};

/** The date and the band start of the first preferred choice. */
export function approvalDefaults(choice: {
  readonly date: string;
  readonly band: TimeBand;
}): { readonly date: string; readonly time: string } {
  return { date: choice.date, time: BAND_START[choice.band] };
}

/**
 * The instant, as an ISO string, at which the Chicago clock shows `time` on
 * `date`; `undefined` when either is empty or not a real date or time.
 */
export function agreedInstant(date: string, time: string): string | undefined {
  const instant = studioInstant(date, time);
  return instant.ok ? instant.value.toISOString() : undefined;
}

/** Whether `date` (Chicago) is before the day `now` falls on. */
export function isBeforeToday(date: string, now: Date): boolean {
  const today = studioDateOf(now);
  return today.ok && /^\d{4}-\d{2}-\d{2}$/.test(date) && date < today.value;
}

/** `now` plus `hours`, as an ISO string. */
export function deadlineAfter(now: string, hours: number): string {
  return new Date(Date.parse(now) + hours * 3_600_000).toISOString();
}
