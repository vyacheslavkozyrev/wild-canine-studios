import { studioDateOf, type CalendarDate } from "./calendar.js";
import { changeBooking, isTime } from "./booking-transitions.js";
import type { Booking, BookingStatus, Instant } from "./entities.js";
import type { PhotoDocument } from "./photo-documents.js";
import { err, ok, type Result } from "./result.js";

// The upload rules of F-17 (architecture decision 44): who may upload or remove
// a session photo, when an upload is stale, and how the delivery due date reads.

const DAY_MS = 86_400_000;

/** A photo left in `uploading` this long without an update is dropped. */
export const STALE_UPLOAD_MS = 24 * 3_600_000;

/** Originals are uploaded to a confirmed or an in-editing booking only (AC-004). */
export function canUploadPhotos(status: BookingStatus): boolean {
  return status === "confirmed" || status === "in_editing";
}

/** A photo is removed only while the gallery is unpublished: the statuses that take uploads (AC-041). */
export function canRemovePhotos(status: BookingStatus): boolean {
  return canUploadPhotos(status);
}

/** An upload with no update for 24 hours: the browser no longer holds the file (AC-016). */
export function isStaleUpload(
  photo: Pick<PhotoDocument, "state" | "updatedAt">,
  now: Instant,
): boolean {
  if (photo.state !== "uploading" || !isTime(now)) return false;
  const updated = Date.parse(photo.updatedAt);
  if (Number.isNaN(updated)) return false;
  return now.getTime() - updated >= STALE_UPLOAD_MS;
}

/** Retry only where it can work: a failed preview, not a file that is no image (AC-033). */
export function photoRetryAllowed(
  photo: Pick<PhotoDocument, "state" | "failureReason">,
): boolean {
  return photo.state === "failed" && photo.failureReason === "preview_failed";
}

export type DeliveryDueStatus =
  | { readonly kind: "published" }
  | { readonly kind: "in_days"; readonly days: number }
  | { readonly kind: "today" }
  | { readonly kind: "overdue"; readonly days: number };

function dayNumber(date: CalendarDate): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const ms = Date.parse(`${date}T00:00:00Z`);
  return Number.isNaN(ms) ? undefined : Math.round(ms / DAY_MS);
}

/** The due date in words by Chicago days: in n days, today, overdue by n days (AC-002, AC-003). */
export function deliveryDueStatus(
  dueDate: CalendarDate,
  published: boolean,
  now: Instant,
): Result<DeliveryDueStatus> {
  const due = dayNumber(dueDate);
  if (due === undefined) return err("invalid_date", ["dueDate"]);
  if (!isTime(now)) return err("invalid_time", ["now"]);
  if (published) return ok({ kind: "published" });
  const today = studioDateOf(now, ["now"]);
  if (!today.ok) return today;
  const current = dayNumber(today.value);
  if (current === undefined) return err("invalid_date", ["now"]);
  const days = due - current;
  if (days > 0) return ok({ kind: "in_days", days });
  if (days === 0) return ok({ kind: "today" });
  return ok({ kind: "overdue", days: -days });
}

/**
 * The first confirmed original moves a confirmed booking to `in_editing`
 * through the state machine; in any other upload state it is returned as it is
 * (AC-014). A booking that cannot take uploads is refused.
 */
export function bookingAfterUpload(
  booking: Booking,
  now: Instant,
): Result<Booking> {
  if (!canUploadPhotos(booking.status)) {
    return err("transition_not_allowed", ["status"]);
  }
  if (booking.status === "in_editing") return ok(booking);
  const change = changeBooking({
    booking,
    event: "photosUploaded",
    actor: "photographer",
    now,
  });
  return change.ok ? ok(change.value.booking) : change;
}
