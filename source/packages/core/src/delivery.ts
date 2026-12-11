import { isTime } from "./booking-transitions.js";
import {
  addDays,
  endOfStudioDay,
  studioDateOf,
  type CalendarDate,
} from "./calendar.js";
import type {
  Booking,
  BookingTerms,
  HolidayDate,
  Instant,
  SessionGallery,
} from "./entities.js";
import { err, ok, type Result } from "./result.js";
import { isPositiveWhole } from "./validate.js";

/**
 * Session date (Chicago) + the delivery days of the booking's terms (F-11 D1),
 * or the holiday's delivery date (F-04 AC-031).
 */
export function deliveryDueDate(
  booking: Pick<Booking, "agreedTime" | "holidaySlot"> & {
    readonly terms: Pick<BookingTerms, "deliveryDays">;
  },
  holidayDate?: HolidayDate,
): Result<CalendarDate> {
  const slot = booking.holidaySlot;
  if (slot) {
    return holidayDate?.id === slot.holidayDateId
      ? ok(holidayDate.deliveryDate)
      : err("invalid_input", ["holidayDate"]);
  }
  const days = booking.terms.deliveryDays;
  if (!isPositiveWhole(days)) {
    return err("invalid_days", ["terms", "deliveryDays"]);
  }
  const { agreedTime } = booking;
  if (!agreedTime) return err("invalid_time", ["agreedTime"]);
  const date = studioDateOf(agreedTime, ["agreedTime"]);
  if (!date.ok) return date;
  return addDays(date.value, days, { days: ["terms", "deliveryDays"] });
}

/** Overdue: past the end of the due date (Chicago), gallery unpublished (F-04 AC-032). */
export function isDeliveryOverdue(
  booking: Pick<Booking, "deliveryDueDate">,
  gallery: Pick<SessionGallery, "publishedAt"> | undefined,
  now: Instant,
): Result<boolean> {
  if (!isTime(now)) return err("invalid_time", ["now"]);
  if (gallery?.publishedAt) return ok(false);
  const { deliveryDueDate: dueDate = "" } = booking;
  const end = endOfStudioDay(dueDate, ["deliveryDueDate"]);
  if (!end.ok) return end;
  return ok(now.getTime() > end.value.getTime());
}
