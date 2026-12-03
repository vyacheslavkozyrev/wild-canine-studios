import { addDays, minutesOfDay, studioInstant } from "./calendar";
import type { HolidayDate, HolidaySlot, HolidaySlotStatus } from "./entities";
import { err, ok, type Result } from "./result";
import { isPositiveWhole } from "./validate";

export const DEFAULT_SLOT_MINUTES = 20;

export type HolidayDateInput = Omit<HolidayDate, "slots" | "slotMinutes"> & {
  readonly slotMinutes?: number;
};

function timeOf(minutes: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/**
 * A holiday date with its slots, all free: back to back from the start time,
 * without a final slot that would run past the end time.
 */
export function buildHolidayDate(input: HolidayDateInput): Result<HolidayDate> {
  const { slotMinutes = DEFAULT_SLOT_MINUTES } = input;
  const date = addDays(input.date, 0, { date: ["date"] });
  if (!date.ok) return date;
  const start = minutesOfDay(input.startTime, ["startTime"]);
  if (!start.ok) return start;
  const end = minutesOfDay(input.endTime, ["endTime"]);
  if (!end.ok) return end;
  if (end.value <= start.value) return err("invalid_time", ["endTime"]);
  if (!isPositiveWhole(slotMinutes)) {
    return err("invalid_count", ["slotMinutes"]);
  }
  const delivery = addDays(input.deliveryDate, 0, { date: ["deliveryDate"] });
  if (!delivery.ok) return delivery;
  if (delivery.value < date.value) return err("invalid_date", ["deliveryDate"]);
  const slots: HolidaySlot[] = [];
  for (let at = start.value; at + slotMinutes <= end.value; at += slotMinutes) {
    slots.push({ startTime: timeOf(at), status: "free" });
  }
  return ok({ ...input, slotMinutes, slots });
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
