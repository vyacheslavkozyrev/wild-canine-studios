import {
  minutesOfDay,
  studioDateOf,
  studioInstant,
  type CalendarDate,
} from "./calendar";
import type { HolidayDate } from "./entities";
import { ok, type Result } from "./result";

// The public offer of F-12: the published holiday dates not yet past, and the
// free slots a client can still choose. The caller passes the time; nothing
// here reads a clock or returns client data.

export interface HolidayOffer {
  readonly dates: readonly HolidayDate[];
  /** The latest delivery date among the offered dates. */
  readonly deliveryDate: CalendarDate;
}

export interface FreeHolidaySlot {
  readonly startTime: string;
  readonly endTime: string;
}

export interface FreeHolidayDate {
  readonly id: string;
  readonly date: CalendarDate;
  readonly slots: readonly FreeHolidaySlot[];
}

/** The calendar day (Chicago) on which the instant `now` falls. */
export function studioToday(now: Date): Result<CalendarDate> {
  return studioDateOf(now);
}

/** The published dates whose day has not passed, in date order, or `null`. */
export function currentHolidayOffer(
  dates: readonly HolidayDate[],
  now: Date,
): Result<HolidayOffer | null> {
  const today = studioToday(now);
  if (!today.ok) return today;
  const offered = dates
    .filter((d) => d.published && d.date >= today.value)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const latest = offered.reduce<CalendarDate | null>(
    (best, d) =>
      best === null || d.deliveryDate > best ? d.deliveryDate : best,
    null,
  );
  if (latest === null) return ok(null);
  return ok({ dates: offered, deliveryDate: latest });
}

function formatTime(minutes: number): string {
  const h = String(Math.floor(minutes / 60)).padStart(2, "0");
  const m = String(minutes % 60).padStart(2, "0");
  return `${h}:${m}`;
}

/** Per offered date its free slots that have not started; a date with none is left out. */
export function freeSlotsOfOffer(
  offer: HolidayOffer,
  now: Date,
): Result<readonly FreeHolidayDate[]> {
  const result: FreeHolidayDate[] = [];
  for (const d of offer.dates) {
    const slots: FreeHolidaySlot[] = [];
    for (const slot of d.slots) {
      if (slot.status !== "free") continue;
      const start = studioInstant(d.date, slot.startTime);
      if (!start.ok) return start;
      if (start.value.getTime() <= now.getTime()) continue;
      const minutes = minutesOfDay(slot.startTime);
      if (!minutes.ok) return minutes;
      slots.push({
        startTime: slot.startTime,
        endTime: formatTime(minutes.value + d.slotMinutes),
      });
    }
    if (slots.length > 0) result.push({ id: d.id, date: d.date, slots });
  }
  return ok(result);
}
