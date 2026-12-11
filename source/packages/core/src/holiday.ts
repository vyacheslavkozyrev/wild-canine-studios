import { addDays, minutesOfDay, studioInstant } from "./calendar.js";
import type { HolidayDate, HolidaySlotStatus } from "./entities.js";
import { err, ok, type Result } from "./result.js";

/** One time window of a holiday date; each window is one session. */
export interface HolidayWindow {
  readonly startTime: string;
  readonly endTime: string;
}

export type HolidayDateInput = Omit<HolidayDate, "slots"> & {
  readonly windows: readonly HolidayWindow[];
};

/**
 * Checks the windows of one date: at least one, each with valid times and an
 * end after its start, none overlapping (touching is allowed). Returns them in
 * time order. An error names the window's index in the given list and field.
 */
export function checkWindows(
  windows: readonly HolidayWindow[],
): Result<readonly HolidayWindow[]> {
  if (windows.length === 0) return err("required", ["windows"]);
  const timed: { index: number; start: number; end: number }[] = [];
  for (const [index, window] of windows.entries()) {
    const start = minutesOfDay(window.startTime, [
      "windows",
      index,
      "startTime",
    ]);
    if (!start.ok) return start;
    const end = minutesOfDay(window.endTime, ["windows", index, "endTime"]);
    if (!end.ok) return end;
    if (end.value <= start.value) {
      return err("invalid_time", ["windows", index, "endTime"]);
    }
    timed.push({ index, start: start.value, end: end.value });
  }
  timed.sort((a, b) => a.start - b.start || a.index - b.index);
  for (const [i, current] of timed.entries()) {
    const previous = timed[i - 1];
    if (previous && current.start < previous.end) {
      return err("invalid_time", ["windows", current.index, "startTime"]);
    }
  }
  return ok(
    timed.flatMap(({ index }) => {
      const window = windows[index];
      return window ? [window] : [];
    }),
  );
}

/** A holiday date with one session per window, all free, in time order. */
export function buildHolidayDate(input: HolidayDateInput): Result<HolidayDate> {
  const date = addDays(input.date, 0, { date: ["date"] });
  if (!date.ok) return date;
  const windows = checkWindows(input.windows);
  if (!windows.ok) return windows;
  const delivery = addDays(input.deliveryDate, 0, { date: ["deliveryDate"] });
  if (!delivery.ok) return delivery;
  if (delivery.value < date.value) return err("invalid_date", ["deliveryDate"]);
  return ok({
    id: input.id,
    date: input.date,
    deliveryDate: input.deliveryDate,
    published: input.published,
    slots: windows.value.map((w) => ({
      startTime: w.startTime,
      endTime: w.endTime,
      status: "free",
    })),
  });
}

const SLOT_CHANGES: Readonly<
  Record<HolidaySlotStatus, readonly HolidaySlotStatus[]>
> = {
  free: ["held", "closed"],
  held: ["booked", "free"],
  booked: ["free"],
  closed: ["free"],
};

/**
 * Checks one slot change: a request holds a free slot; a paid deposit books a
 * held one; a decline or expiry frees a held one; a cancellation frees a
 * booked one; the photographer closes a free slot and frees a closed one.
 */
export function changeSlotStatus(
  from: HolidaySlotStatus,
  to: HolidaySlotStatus,
): Result<HolidaySlotStatus> {
  return SLOT_CHANGES[from].includes(to)
    ? ok(to)
    : err("slot_change_invalid", ["status"]);
}

/** Changes the status of the slot starting at `startTime`. */
export function setSlotStatus(
  holiday: HolidayDate,
  startTime: string,
  to: HolidaySlotStatus,
): Result<HolidayDate> {
  const index = holiday.slots.findIndex((s) => s.startTime === startTime);
  const slot = holiday.slots[index];
  if (!slot) return err("invalid_time", ["startTime"]);
  const changed = changeSlotStatus(slot.status, to);
  if (!changed.ok) return err(changed.error.code, ["slots", index, "status"]);
  const slots = holiday.slots.map((s, i) =>
    i === index ? { ...s, status: changed.value } : s,
  );
  return ok({ ...holiday, slots });
}

/**
 * Holds a slot for a request. It must be free, on a published date, and start
 * after `now` (the slot's start is Chicago wall-clock time on its date).
 */
export function holdSlot(
  holiday: HolidayDate,
  startTime: string,
  now: Date,
): Result<HolidayDate> {
  const slot = holiday.slots.find((s) => s.startTime === startTime);
  if (!slot) return err("invalid_time", ["startTime"]);
  if (!holiday.published) return err("holiday_date_not_published", ["date"]);
  if (slot.status !== "free") return err("slot_not_free", ["startTime"]);
  const startsAt = studioInstant(holiday.date, startTime, {
    date: ["date"],
    time: ["startTime"],
  });
  if (!startsAt.ok) return startsAt;
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    return err("invalid_time", ["now"]);
  }
  if (startsAt.value.getTime() <= now.getTime()) {
    return err("slot_started", ["startTime"]);
  }
  return setSlotStatus(holiday, startTime, "held");
}
