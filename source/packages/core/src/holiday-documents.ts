import { z } from "zod";
import { addDays, minutesOfDay } from "./calendar.js";
import type { DocumentTime } from "./content-documents.js";
import {
  documentTime,
  documentType,
  missingOr,
  text,
} from "./document-schema.js";
import type { HolidayDate } from "./entities.js";
import {
  buildHolidayDate,
  checkWindows,
  setSlotStatus,
  type HolidayWindow,
} from "./holiday.js";
import { err, ok, type Result } from "./result.js";
import { parseWith } from "./validate.js";

// The holiday date document of F-12 (architecture decision 30): the F-04
// `HolidayDate` with the document's `type` and `updatedAt`, and the rules that
// change it. An error names the field in its path and a code, never the value.

export interface HolidayDateDocument extends HolidayDate {
  readonly type: "holidayDate";
  /** Raised by every write, so a hold is a conditional write (F-14 D5). */
  readonly version: number;
  readonly updatedAt: DocumentTime;
}

/** What the photographer enters; the id and the sessions are not. */
export interface HolidayDateEntry {
  readonly date: string;
  readonly deliveryDate: string;
  readonly published: boolean;
  readonly windows: readonly HolidayWindow[];
}

const flag = z.boolean({ error: missingOr("invalid_input") });
const raw = z.string("required");
// A date stored before F-14 has no counter: it starts at 0.
const version = z
  .number({ error: "invalid_input" })
  .int("invalid_input")
  .nonnegative("invalid_input")
  .default(0);

function checkDates(
  value: { readonly date: string; readonly deliveryDate: string },
  ctx: z.RefinementCtx,
): void {
  const fail = (message: string, path: string) =>
    ctx.addIssue({ code: "custom", message, path: [path] });
  const date = addDays(value.date, 0);
  if (!date.ok) fail("invalid_date", "date");
  const delivery = addDays(value.deliveryDate, 0);
  if (!delivery.ok) fail("invalid_date", "deliveryDate");
  if (date.ok && delivery.ok && delivery.value < date.value) {
    fail("invalid_date", "deliveryDate");
  }
}

const windowSchema = z.object({ startTime: raw, endTime: raw }, "required");

export const holidayDateInputSchema = z
  .object(
    {
      date: raw,
      deliveryDate: raw,
      published: flag,
      windows: z.array(windowSchema, { error: missingOr("invalid_input") }),
    },
    "required",
  )
  .superRefine((value, ctx) => {
    const windows = checkWindows(value.windows);
    if (!windows.ok) {
      ctx.addIssue({
        code: "custom",
        message: windows.error.code,
        path: [...(windows.error.path ?? [])],
      });
    }
    checkDates(value, ctx);
  });

const slotSchema = z
  .object(
    {
      startTime: raw.refine((t) => minutesOfDay(t).ok, "invalid_time"),
      endTime: raw.refine((t) => minutesOfDay(t).ok, "invalid_time"),
      status: z.enum(["free", "held", "booked", "closed"], {
        error: missingOr("invalid_status"),
      }),
    },
    "required",
  )
  .refine(
    (s) => {
      const start = minutesOfDay(s.startTime);
      const end = minutesOfDay(s.endTime);
      return start.ok && end.ok && end.value > start.value;
    },
    { message: "invalid_time", path: ["endTime"] },
  );

export const holidayDateDocumentSchema = z
  .object(
    {
      id: text,
      type: documentType("holidayDate"),
      date: raw,
      deliveryDate: raw,
      published: flag,
      slots: z.array(slotSchema, { error: missingOr("invalid_input") }),
      version,
      updatedAt: documentTime,
    },
    "required",
  )
  .superRefine((value, ctx) => checkDates(value, ctx));

/** Checks the schedule fields of a holiday date as the photographer enters them. */
export function validateHolidayDateInput(
  input: unknown,
): Result<HolidayDateEntry> {
  return parseWith(holidayDateInputSchema, input);
}

// The shape saved before the amendment of 2026-12-08: one window and a slot
// length at the top, and sessions with a start time only.
const legacySlotSchema = z.strictObject(
  {
    startTime: raw.refine((t) => minutesOfDay(t).ok, "invalid_time"),
    status: z.enum(["free", "held", "booked", "closed"], {
      error: missingOr("invalid_status"),
    }),
  },
  "required",
);

const legacyDocumentSchema = z
  .strictObject(
    {
      id: text,
      type: documentType("holidayDate"),
      date: raw,
      deliveryDate: raw,
      published: flag,
      startTime: raw.refine((t) => minutesOfDay(t).ok, "invalid_time"),
      endTime: raw.refine((t) => minutesOfDay(t).ok, "invalid_time"),
      slotMinutes: z
        .number({ error: missingOr("invalid_input") })
        .int("invalid_input")
        .positive("invalid_input"),
      slots: z.array(legacySlotSchema, { error: missingOr("invalid_input") }),
      updatedAt: documentTime,
    },
    "required",
  )
  .superRefine((value, ctx) => {
    checkDates(value, ctx);
    const start = minutesOfDay(value.startTime);
    const end = minutesOfDay(value.endTime);
    if (start.ok && end.ok && end.value <= start.value) {
      ctx.addIssue({
        code: "custom",
        message: "invalid_time",
        path: ["endTime"],
      });
    }
    if (!end.ok) return;
    value.slots.forEach((slot, index) => {
      const at = minutesOfDay(slot.startTime);
      if (at.ok && at.value + value.slotMinutes > end.value) {
        ctx.addIssue({
          code: "custom",
          message: "invalid_time",
          path: ["slots", index, "startTime"],
        });
      }
    });
  });

const clock = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

function fromLegacy(
  old: z.infer<typeof legacyDocumentSchema>,
): HolidayDateDocument {
  return {
    id: old.id,
    type: "holidayDate",
    date: old.date,
    deliveryDate: old.deliveryDate,
    published: old.published,
    slots: old.slots.map((slot) => {
      const start = minutesOfDay(slot.startTime);
      return {
        startTime: slot.startTime,
        endTime: clock((start.ok ? start.value : 0) + old.slotMinutes),
        status: slot.status,
      };
    }),
    version: 0,
    updatedAt: old.updatedAt,
  };
}

const isLegacy = (input: unknown): boolean =>
  typeof input === "object" &&
  input !== null &&
  ("slotMinutes" in input || "startTime" in input || "endTime" in input);

/**
 * Checks the shape of a stored holiday date document. A date saved before the
 * amendment of 2026-12-08 (a window and a slot length, sessions with a start
 * time only) is returned in the current shape: each session ends one slot
 * length after it starts.
 */
export function validateHolidayDateDocument(
  input: unknown,
): Result<HolidayDateDocument> {
  if (!isLegacy(input)) return parseWith(holidayDateDocumentSchema, input);
  const parsed = parseWith(legacyDocumentSchema, input);
  return parsed.ok ? ok(fromLegacy(parsed.value)) : parsed;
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
 * gets `meta.id` and one free session per window; `others` are the other stored
 * dates, for the one-date-per-day rule. A window whose session is held or
 * booked cannot change or be removed, and while one exists the day cannot
 * change (`schedule_locked`) and the date cannot be unpublished; the delivery
 * date can change. A window saved unchanged keeps its session's status; a new
 * or changed window gets a free session.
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
    return ok({ ...built.value, type: "holidayDate", version: 0, updatedAt });
  }
  const sameWindow = (
    slot: { readonly startTime: string; readonly endTime: string },
    window: HolidayWindow,
  ) => slot.startTime === window.startTime && slot.endTime === window.endTime;
  if (isLocked(stored)) {
    if (entry.date !== stored.date) return err("schedule_locked", ["date"]);
    for (const slot of stored.slots) {
      if (slot.status !== "held" && slot.status !== "booked") continue;
      if (entry.windows.some((w) => sameWindow(slot, w))) continue;
      const index = entry.windows.findIndex(
        (w) => w.startTime === slot.startTime,
      );
      return err(
        "schedule_locked",
        index < 0 ? ["windows"] : ["windows", index, "endTime"],
      );
    }
    if (stored.published && !entry.published) {
      return err("has_held_or_booked_slots", ["published"]);
    }
  }
  const windows = checkWindows(entry.windows);
  if (!windows.ok) return windows;
  const slots = windows.value.map((window) => {
    const kept = stored.slots.find((s) => sameWindow(s, window));
    return kept ?? { ...window, status: "free" as const };
  });
  return ok({
    ...stored,
    date: entry.date,
    deliveryDate: entry.deliveryDate,
    published: entry.published,
    slots,
    version: stored.version + 1,
    updatedAt,
  });
}

function withSlot(
  holiday: HolidayDateDocument,
  changed: HolidayDate,
  now: Date,
): HolidayDateDocument {
  return {
    ...holiday,
    slots: changed.slots,
    version: holiday.version + 1,
    updatedAt: now.toISOString(),
  };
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
