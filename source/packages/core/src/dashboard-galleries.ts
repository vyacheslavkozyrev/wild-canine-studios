import { addDays, endOfStudioDay, studioDateOf } from "./calendar.js";
import type { BookingStatus, Id, Instant } from "./entities.js";
import type {
  GalleryReminderKind,
  GalleryReminderState,
} from "./gallery-documents.js";

// The gallery deadline panels of the admin dashboard (F-23). Time is always
// passed in; nothing here reads the clock. A row carries ids and dates only,
// never an email address or a token (AC-029).

/** Both lists look this many days ahead, to the end of that Chicago day (AC-028). */
export const GALLERY_WINDOW_DAYS = 30;

export type ReminderStatus = "sent" | "failed" | "not_yet_due";

/** A gallery with its booking's status, as the panels read them. */
export interface GalleryForDashboard {
  readonly gallery: {
    readonly bookingId: Id;
    readonly closesAt?: Instant | undefined;
    readonly reopenedUntil?: Instant | undefined;
    readonly deleteAfter?: Instant | undefined;
    readonly photosDeletedAt?: Instant | undefined;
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

export interface GalleryClosingRow {
  readonly bookingId: Id;
  readonly closesAt: Instant;
  readonly delivered: boolean;
  readonly reminder: ReminderStatus;
}

export interface PhotosBeingDeletedRow {
  readonly bookingId: Id;
  readonly deleteAfter: Instant;
  readonly reminder: ReminderStatus;
}

function windowEnd(now: Instant): number | undefined {
  const today = studioDateOf(now);
  if (!today.ok) return undefined;
  const last = addDays(today.value, GALLERY_WINDOW_DAYS);
  if (!last.ok) return undefined;
  const end = endOfStudioDay(last.value);
  return end.ok ? end.value.getTime() : undefined;
}

function reminderStatus(
  entry: GalleryForDashboard["gallery"],
  kind: GalleryReminderKind,
  forDate: Instant,
): ReminderStatus {
  const mine = (entry.reminders ?? []).filter(
    (reminder) =>
      reminder.kind === kind &&
      reminder.forDate.getTime() === forDate.getTime(),
  );
  if (mine.some((reminder) => reminder.state === "sent")) return "sent";
  if (mine.some((reminder) => reminder.state === "failed")) return "failed";
  return "not_yet_due";
}

function inRange(time: number, now: Instant, end: number): boolean {
  return time >= now.getTime() && time <= end;
}

/**
 * The open galleries (`gallery_open`, `delivered`) whose effective close time
 * (`reopenedUntil`, else `closesAt`) falls from now to the end of the Chicago
 * day 30 days ahead, earliest first. A closed gallery is not listed.
 */
export function galleriesClosing(
  galleries: readonly GalleryForDashboard[],
  now: Instant,
): GalleryClosingRow[] {
  const end = windowEnd(now);
  if (end === undefined) return [];
  const rows: GalleryClosingRow[] = [];
  for (const { gallery, status } of galleries) {
    if (status !== "gallery_open" && status !== "delivered") continue;
    const closesAt = gallery.reopenedUntil ?? gallery.closesAt;
    if (closesAt === undefined || !inRange(closesAt.getTime(), now, end))
      continue;
    rows.push({
      bookingId: gallery.bookingId,
      closesAt,
      delivered: status === "delivered",
      reminder: reminderStatus(gallery, "closing", closesAt),
    });
  }
  return rows.sort((a, b) => a.closesAt.getTime() - b.closesAt.getTime());
}

/**
 * The galleries whose photos are still stored and whose delete-after date
 * falls from now to the end of the Chicago day 30 days ahead, earliest first.
 */
export function photosBeingDeleted(
  galleries: readonly GalleryForDashboard[],
  now: Instant,
): PhotosBeingDeletedRow[] {
  const end = windowEnd(now);
  if (end === undefined) return [];
  const rows: PhotosBeingDeletedRow[] = [];
  for (const { gallery } of galleries) {
    const { deleteAfter } = gallery;
    if (gallery.photosDeletedAt || deleteAfter === undefined) continue;
    if (!inRange(deleteAfter.getTime(), now, end)) continue;
    rows.push({
      bookingId: gallery.bookingId,
      deleteAfter,
      reminder: reminderStatus(gallery, "deletion", deleteAfter),
    });
  }
  return rows.sort((a, b) => a.deleteAfter.getTime() - b.deleteAfter.getTime());
}
