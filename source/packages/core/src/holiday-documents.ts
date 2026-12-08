import { z } from "zod";
import { addDays, minutesOfDay } from "./calendar";
import type { DocumentTime } from "./content-documents";
import { documentTime, documentType, missingOr, text } from "./document-schema";
import type { HolidayDate } from "./entities";
import {
  buildHolidayDate,
  DEFAULT_SLOT_MINUTES,
  setSlotStatus,
} from "./holiday";
import { err, ok, type Result } from "./result";
import { isPositiveWhole, parseWith } from "./validate";

// The holiday date document of F-12 (architecture decision 30): the F-04
// `HolidayDate` with the document's `type` and `updatedAt`, and the rules that
// change it. An error names the field in its path and a code, never the value.

export interface HolidayDateDocument extends HolidayDate {
  readonly type: "holidayDate";
  readonly updatedAt: DocumentTime;
}

/** What the photographer enters; the id, the slots and the slot length are not. */
export interface HolidayDateEntry {
  readonly date: string;
  readonly startTime: string;
  readonly endTime: string;
  readonly deliveryDate: string;
  readonly published: boolean;
}

const flag = z.boolean({ error: missingOr("invalid_input") });
const raw = z.string("required");

function checkSchedule(
  value: {
    readonly date: string;
    readonly startTime: string;
    readonly endTime: string;
    readonly deliveryDate: string;
  },
  ctx: z.RefinementCtx,
  slotMinutes: number,
): void {
  const fail = (message: string, path: string) =>
    ctx.addIssue({ code: "custom", message, path: [path] });
  const date = addDays(value.date, 0);
  if (!date.ok) fail("invalid_date", "date");
  const start = minutesOfDay(value.startTime);
  if (!start.ok) fail("invalid_time", "startTime");
  const end = minutesOfDay(value.endTime);
  if (!end.ok) fail("invalid_time", "endTime");
  const delivery = addDays(value.deliveryDate, 0);
  if (!delivery.ok) fail("invalid_date", "deliveryDate");
  if (start.ok && end.ok) {
    if (end.value <= start.value) fail("invalid_time", "endTime");
    else if (end.value - start.value < slotMinutes)
      fail("too_small", "endTime");
  }
  if (date.ok && delivery.ok && delivery.value < date.value) {
    fail("invalid_date", "deliveryDate");
  }
}

export const holidayDateInputSchema = z
  .object(
    {
      date: raw,
      startTime: raw,
      endTime: raw,
      deliveryDate: raw,
      published: flag,
    },
    "required",
  )
  .superRefine((value, ctx) => checkSchedule(value, ctx, DEFAULT_SLOT_MINUTES));

const slotSchema = z.object(
  {
    startTime: raw.refine((t) => minutesOfDay(t).ok, "invalid_time"),
    status: z.enum(["free", "held", "booked", "closed"], {
      error: missingOr("invalid_status"),
    }),
  },
  "required",
);

export const holidayDateDocumentSchema = z
  .object(
    {
      id: text,
      type: documentType("holidayDate"),
      date: raw,
      startTime: raw,
      endTime: raw,
      slotMinutes: z.custom<number>(isPositiveWhole, "invalid_count"),
      deliveryDate: raw,
      published: flag,
      slots: z.array(slotSchema, { error: missingOr("invalid_input") }),
      updatedAt: documentTime,
    },
    "required",
  )
  .superRefine((value, ctx) => {
    if (isPositiveWhole(value.slotMinutes)) {
      checkSchedule(value, ctx, value.slotMinutes);
    }
  });

/** Checks the schedule fields of a holiday date as the photographer enters them. */
export function validateHolidayDateInput(
  input: unknown,
): Result<HolidayDateEntry> {
  return parseWith(holidayDateInputSchema, input);
}

/** Checks the shape of a stored holiday date document. */
export function validateHolidayDateDocument(
  input: unknown,
): Result<HolidayDateDocument> {
  return parseWith(holidayDateDocumentSchema, input);
}

function isLocked(holiday: HolidayDate): boolean {
  return holiday.slots.some(
    (s) => s.status === "held" || s.status === "booked",
  );
}

/** A date cannot be unpublished or deleted while a slot is held or booked. */
export function canUnpublishOrDelete(
  holiday: HolidayDateDocument,
): Result<HolidayDateDocument> {
  return isLocked(holiday)
    ? err("has_held_or_booked_slots", ["slots"])
    : ok(holiday);
}

/**
 * The document to write for a save. `stored` is `null` for a new date, which
 * gets `meta.id` and all its slots free; `others` are the other stored dates,
 * for the one-date-per-day rule. While a slot is held or booked the date, start
 * and end cannot change (`schedule_locked`) and the date cannot be unpublished;
 * the delivery date can. With none, a change of the times rebuilds the slots,
 * all free; otherwise the slots stay as they are.
 */
export function planHolidayDateSave(
  stored: HolidayDateDocument | null,
  input: unknown,
  others: readonly HolidayDate[],
  meta: { readonly id: string; readonly now: Date },
): Result<HolidayDateDocument> {
  const parsed = validateHolidayDateInput(input);
  if (!parsed.ok) return parsed;
  const entry = parsed.value;
  if (!(meta.now instanceof Date) || Number.isNaN(meta.now.getTime())) {
    return err("invalid_time", ["now"]);
  }
  const id = stored?.id ?? meta.id;
  if (others.some((o) => o.id !== id && o.date === entry.date)) {
    return err("date_taken", ["date"]);
  }
  const updatedAt = meta.now.toISOString();
  if (stored === null) {
    const built = buildHolidayDate({ ...entry, id });
    if (!built.ok) return built;
    return ok({ ...built.value, type: "holidayDate", updatedAt });
  }
  const timesChanged =
    entry.startTime !== stored.startTime ||
    entry.endTime !== stored.endTime ||
    stored.slotMinutes !== DEFAULT_SLOT_MINUTES;
  if (isLocked(stored)) {
    const changed = (["date", "startTime", "endTime"] as const).find(
      (field) => entry[field] !== stored[field],
    );
    if (changed !== undefined || timesChanged) {
      return err("schedule_locked", [changed ?? "startTime"]);
    }
    if (stored.published && !entry.published) {
      return err("has_held_or_booked_slots", ["published"]);
    }
  }
  if (!timesChanged) {
    return ok({ ...stored, ...entry, updatedAt });
  }
  const built = buildHolidayDate({ ...entry, id });
  if (!built.ok) return built;
  return ok({ ...built.value, type: "holidayDate", updatedAt });
}

function withSlot(
  holiday: HolidayDateDocument,
  changed: HolidayDate,
  now: Date,
): HolidayDateDocument {
  return { ...holiday, slots: changed.slots, updatedAt: now.toISOString() };
}

/** Closes a free slot. A held or booked slot cannot be closed. */
export function closeSlot(
  holiday: HolidayDateDocument,
  startTime: string,
  now: Date,
): Result<HolidayDateDocument> {
  const index = holiday.slots.findIndex((s) => s.startTime === startTime);
  const status = holiday.slots[index]?.status;
  if (status === "held" || status === "booked") {
    return err("slot_not_closable", ["slots", index, "status"]);
  }
  const changed = setSlotStatus(holiday, startTime, "closed");
  return changed.ok ? ok(withSlot(holiday, changed.value, now)) : changed;
}

/** Reopens a closed slot; any other slot is refused. */
export function reopenSlot(
  holiday: HolidayDateDocument,
  startTime: string,
  now: Date,
): Result<HolidayDateDocument> {
  const index = holiday.slots.findIndex((s) => s.startTime === startTime);
  const status = holiday.slots[index]?.status;
  if (status !== undefined && status !== "closed") {
    return err("slot_change_invalid", ["slots", index, "status"]);
  }
  const changed = setSlotStatus(holiday, startTime, "free");
  return changed.ok ? ok(withSlot(holiday, changed.value, now)) : changed;
}
