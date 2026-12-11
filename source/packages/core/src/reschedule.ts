import {
  isTime,
  type BookingChange,
  type BookingEffect,
} from "./booking-transitions.js";
import { studioInstant } from "./calendar.js";
import { deliveryDueDate } from "./delivery.js";
import type {
  Booking,
  HolidayDate,
  Instant,
  RescheduleReason,
  TimeOfDay,
} from "./entities.js";
import { holdSlot } from "./holiday.js";
import { err, ok, type Result } from "./result.js";

/** A client reschedule needs 48 hours' notice before the agreed time. */
const CLIENT_NOTICE_MS = 48 * 3_600_000;
const REASONS: readonly RescheduleReason[] = ["client", "weather", "studio"];

export interface RescheduleInput {
  readonly booking: Booking;
  readonly reason: RescheduleReason;
  readonly now: Instant;
  /** A booking without a holiday slot: the new agreed time. */
  readonly newTime?: Instant;
  /** A holiday booking: the new slot, with its holiday date as stored now. */
  readonly newSlot?: {
    readonly holidayDate: HolidayDate;
    readonly startTime: TimeOfDay;
  };
}

function checkReason(input: RescheduleInput, current: Instant): Result<true> {
  const { booking, reason, now } = input;
  if (!REASONS.includes(reason)) return err("invalid_input", ["reason"]);
  if (reason !== "client") return ok(true);
  if (booking.reschedules.some((r) => r.reason === "client")) {
    return err("client_reschedule_used", ["reason"]);
  }
  return current.getTime() - now.getTime() >= CLIENT_NOTICE_MS
    ? ok(true)
    : err("client_reschedule_too_late", ["reason"]);
}

type NewSession = Pick<Booking, "holidaySlot"> & {
  agreedTime: Instant;
  holidayDate?: HolidayDate;
  effects: BookingEffect[];
};

function newSession(input: RescheduleInput): Result<NewSession> {
  const { booking, newTime, newSlot, now } = input;
  const old = booking.holidaySlot;
  if (!old) {
    if (newSlot) return err("holiday_slot_not_allowed", ["newSlot"]);
    if (!isTime(newTime) || newTime.getTime() <= now.getTime()) {
      return err("invalid_time", ["newTime"]);
    }
    return ok({ agreedTime: newTime, effects: [] });
  }
  if (!newSlot) return err("holiday_slot_required", ["newSlot"]);
  if (newTime !== undefined) return err("invalid_input", ["newTime"]);
  const { holidayDate, startTime } = newSlot;
  // Free, published and in the future, as a request needs (T007).
  const held = holdSlot(holidayDate, startTime, now);
  if (!held.ok) return err(held.error.code, ["newSlot", "startTime"]);
  const at = studioInstant(holidayDate.date, startTime);
  if (!at.ok) return at;
  const slot = { holidayDateId: holidayDate.id, startTime };
  return ok({
    agreedTime: at.value,
    holidaySlot: slot,
    holidayDate,
    // The new slot goes free → held → booked, the changes T007 allows.
    effects: [
      { kind: "freeSlot", ...old },
      { kind: "holdSlot", ...slot },
      { kind: "bookSlot", ...slot },
    ],
  });
}

/**
 * Moves a confirmed booking to a new time (F-04 AC-026, D4): records the
 * change, recomputes the delivery due date (AC-031) with the delivery days of
 * the booking's terms (F-11 D1) and, for a holiday booking, frees the old slot
 * and books the new one.
 */
export function rescheduleBooking(
  input: RescheduleInput,
): Result<BookingChange> {
  const { booking, reason, now } = input;
  if (!isTime(now)) return err("invalid_time", ["now"]);
  if (booking.status !== "confirmed") {
    return err("transition_not_allowed", ["status"]);
  }
  const current = booking.agreedTime;
  if (!isTime(current)) return err("invalid_time", ["agreedTime"]);
  const allowed = checkReason(input, current);
  if (!allowed.ok) return allowed;
  const next = newSession(input);
  if (!next.ok) return next;
  const { agreedTime, holidaySlot, holidayDate, effects } = next.value;
  const due = deliveryDueDate(
    { ...next.value, terms: booking.terms },
    holidayDate,
  );
  if (!due.ok) return due;
  const change = { at: now, from: current, to: agreedTime, reason };
  return ok({
    booking: {
      ...booking,
      agreedTime,
      ...(holidaySlot && { holidaySlot }),
      deliveryDueDate: due.value,
      reschedules: [...booking.reschedules, change],
    },
    effects,
  });
}
