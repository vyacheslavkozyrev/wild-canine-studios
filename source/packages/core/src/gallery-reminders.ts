import { isTime } from "./booking-transitions.js";
import type { BookingStatus, Id, Instant } from "./entities.js";
import type {
  GalleryReminderKind,
  GalleryReminderState,
} from "./gallery-documents.js";
import { err, ok, type FieldPath, type Result } from "./result.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** A closing reminder is due this many days before the effective close time (F-21 D6). */
export const CLOSING_REMINDER_DAYS = 7;

/** A deletion reminder is due this many days before `deleteAfter` (F-21 D6). */
export const DELETION_REMINDER_DAYS = 30;

/** A gallery with its booking's status, as the reminder step reads them. */
export interface GalleryForReminder {
  readonly gallery: {
    readonly id: Id;
    readonly bookingId: Id;
    readonly publishedAt?: Instant | undefined;
    readonly closesAt?: Instant | undefined;
    readonly reopenedUntil?: Instant | undefined;
    readonly deleteAfter?: Instant | undefined;
    readonly photosDeletedAt?: Instant | undefined;
    /** Reminders already recorded; a `sent` one blocks its date, a `failed` one is tried again. */
    readonly reminders?:
      | readonly {
          readonly kind: GalleryReminderKind;
          readonly forDate: Instant;
          readonly state: GalleryReminderState;
        }[]
      | undefined;
  };
  readonly status: BookingStatus;
}

export interface ReminderDue {
  readonly galleryId: Id;
  readonly bookingId: Id;
  readonly kind: GalleryReminderKind;
  /** The close or deletion time the reminder is for. */
  readonly forDate: Instant;
}

const CLOSING_STATUSES: readonly BookingStatus[] = [
  "gallery_open",
  "delivered",
];

function timeOf(value: unknown, path: FieldPath): Result<number> {
  return isTime(value) ? ok(value.getTime()) : err("invalid_time", path);
}

/** Due when the date is still ahead and within `days` of now (the edge at `days` is due). */
function inWindow(end: number, now: number, days: number): boolean {
  return end > now && end - now <= days * DAY_MS;
}

/**
 * The reminders to send now (F-21 AC-038): closing, for `gallery_open` and
 * `delivered`, within 7 days of the effective close time (`reopenedUntil`,
 * else `closesAt`); deletion, for `closed`, within 30 days of `deleteAfter`.
 * None for a date already in the past, one already sent for that date (a failed one stays due, AC-042),
 * or a booking that is `expired`, cancelled or has no published gallery.
 */
export function remindersDue(
  galleries: readonly GalleryForReminder[],
  now: Instant,
): Result<readonly ReminderDue[]> {
  const current = timeOf(now, ["now"]);
  if (!current.ok) return current;
  const due: ReminderDue[] = [];
  for (const [i, { gallery, status }] of galleries.entries()) {
    if (!gallery.publishedAt || gallery.photosDeletedAt) continue;
    const kind: GalleryReminderKind | undefined = CLOSING_STATUSES.includes(
      status,
    )
      ? "closing"
      : status === "closed"
        ? "deletion"
        : undefined;
    if (kind === undefined) continue;
    const field =
      kind === "deletion"
        ? "deleteAfter"
        : gallery.reopenedUntil
          ? "reopenedUntil"
          : "closesAt";
    const forDate = gallery[field];
    const end = timeOf(forDate, ["galleries", i, "gallery", field]);
    if (!end.ok) return end;
    const days =
      kind === "closing" ? CLOSING_REMINDER_DAYS : DELETION_REMINDER_DAYS;
    if (!inWindow(end.value, current.value, days)) continue;
    const reminded = (gallery.reminders ?? []).some(
      (reminder) =>
        reminder.state === "sent" &&
        reminder.kind === kind &&
        reminder.forDate.getTime() === end.value,
    );
    if (reminded || forDate === undefined) continue;
    due.push({
      galleryId: gallery.id,
      bookingId: gallery.bookingId,
      kind,
      forDate,
    });
  }
  return ok(due);
}
