import { isTime } from "./booking-transitions.js";
import { endOfStudioDayAfter } from "./calendar.js";
import type {
  BookingStatus,
  Cents,
  Id,
  Instant,
  PricingSettings,
  SessionGallery,
} from "./entities.js";
import { isWholeCents } from "./money.js";
import { err, ok, type FieldPath, type Result } from "./result.js";
import { isPositiveWhole } from "./validate.js";

type GalleryDates = Pick<
  SessionGallery,
  "publishedAt" | "closesAt" | "reopenedUntil" | "deleteAfter"
> & {
  /** F-21: set once the photos are deleted. */
  readonly photosDeletedAt?: Instant | undefined;
};

/** A gallery with the status of its booking, as the daily job reads them. */
export interface GalleryWithStatus {
  readonly gallery: GalleryDates & Pick<SessionGallery, "id" | "bookingId">;
  readonly status: BookingStatus;
}

export interface GalleryToClose {
  readonly galleryId: Id;
  readonly bookingId: Id;
  /** `closeAgain` for a gallery reopened by restoring, else `close`. */
  readonly event: "close" | "closeAgain";
  readonly reopened: boolean;
}

export interface GalleryToDelete {
  readonly galleryId: Id;
  readonly bookingId: Id;
}

export interface GalleriesDue {
  readonly toClose: readonly GalleryToClose[];
  readonly toDelete: readonly GalleryToDelete[];
}

const OPEN_STATUSES: readonly BookingStatus[] = ["gallery_open", "delivered"];

/** Close and delete dates set at publishing (F-04 AC-027). */
export function publishGallery(
  publishedAt: Instant,
  settings: Pick<PricingSettings, "galleryWindowDays" | "storageDays">,
): Result<
  Required<Pick<GalleryDates, "publishedAt" | "closesAt" | "deleteAfter">>
> {
  const at = (field: keyof typeof settings) => {
    if (!isPositiveWhole(settings[field])) {
      return err<Date>("invalid_days", ["settings", field]);
    }
    return endOfStudioDayAfter(publishedAt, settings[field], {
      instant: ["publishedAt"],
    });
  };
  const closesAt = at("galleryWindowDays");
  if (!closesAt.ok) return closesAt;
  const deleteAfter = at("storageDays");
  if (!deleteAfter.ok) return deleteAfter;
  return ok({
    publishedAt,
    closesAt: closesAt.value,
    deleteAfter: deleteAfter.value,
  });
}

function timeOf(value: unknown, path: FieldPath): Result<number> {
  return isTime(value) ? ok(value.getTime()) : err("invalid_time", path);
}

/** Open: published, its booking open, before `reopenedUntil` or else `closesAt` (F-04 AC-028). */
export function isGalleryOpen(
  gallery: GalleryDates,
  status: BookingStatus,
  now: Instant,
): Result<boolean> {
  const current = timeOf(now, ["now"]);
  if (!current.ok) return current;
  if (!gallery.publishedAt || !OPEN_STATUSES.includes(status)) return ok(false);
  const field = gallery.reopenedUntil ? "reopenedUntil" : "closesAt";
  const end = timeOf(gallery[field], [field]);
  return end.ok ? ok(current.value < end.value) : end;
}

function checkRestorable(
  gallery: GalleryDates,
  status: BookingStatus,
  now: Instant,
): Result<number> {
  const current = timeOf(now, ["now"]);
  if (!current.ok) return current;
  if (status !== "closed") return err("gallery_not_closed", ["status"]);
  const deleteAfter = timeOf(gallery.deleteAfter, ["deleteAfter"]);
  if (!deleteAfter.ok) return deleteAfter;
  if (current.value >= deleteAfter.value) return err("storage_period_over");
  return deleteAfter;
}

/** The fee to restore a closed gallery whose photos are still stored (F-04 AC-029). */
export function restoringFee(
  gallery: GalleryDates,
  status: BookingStatus,
  settings: Pick<PricingSettings, "restoringFeeCents">,
  now: Instant,
): Result<Cents> {
  const allowed = checkRestorable(gallery, status, now);
  if (!allowed.ok) return allowed;
  const fee = settings.restoringFeeCents;
  return isWholeCents(fee)
    ? ok(fee)
    : err("invalid_amount", ["settings", "restoringFeeCents"]);
}

/** For `restoringPaid` at `paidAt`, given the status before it (`closed`): end of day + reopen days, never past `deleteAfter` (F-04 AC-029). */
export function reopenedUntil(
  gallery: GalleryDates,
  status: BookingStatus,
  settings: Pick<PricingSettings, "reopenDays">,
  paidAt: Instant,
): Result<Instant> {
  const deleteAfter = checkRestorable(gallery, status, paidAt);
  if (!deleteAfter.ok) return deleteAfter;
  const days = settings.reopenDays;
  if (!isPositiveWhole(days)) {
    return err("invalid_days", ["settings", "reopenDays"]);
  }
  const until = endOfStudioDayAfter(paidAt, days);
  if (!until.ok) return until;
  return ok(new Date(Math.min(until.value.getTime(), deleteAfter.value)));
}

/**
 * The daily job's lists (F-04 AC-030, F-21 AC-030). A gallery whose photos are
 * deleted, and an `expired` one, is in neither. A gallery past `deleteAfter`
 * that is still open is in both: closed first, then deleted in the same run.
 */
export function galleriesDue(
  galleries: readonly GalleryWithStatus[],
  now: Instant,
): Result<GalleriesDue> {
  const current = timeOf(now, ["now"]);
  if (!current.ok) return current;
  const toClose: GalleryToClose[] = [];
  const toDelete: GalleryToDelete[] = [];
  for (const [i, { gallery, status }] of galleries.entries()) {
    if (gallery.photosDeletedAt) continue;
    const ids = { galleryId: gallery.id, bookingId: gallery.bookingId };
    const path = (sub: FieldPath = []) => ["galleries", i, "gallery", ...sub];
    if (status === "closed") {
      const end = timeOf(gallery.deleteAfter, path(["deleteAfter"]));
      if (!end.ok) return end;
      if (current.value >= end.value) toDelete.push(ids);
    } else if (OPEN_STATUSES.includes(status)) {
      const open = isGalleryOpen(gallery, status, now);
      if (!open.ok) return err(open.error.code, path(open.error.path));
      if (open.value || !gallery.publishedAt) continue;
      const reopened = gallery.reopenedUntil !== undefined;
      toClose.push({
        ...ids,
        event: reopened ? "closeAgain" : "close",
        reopened,
      });
      const end = timeOf(gallery.deleteAfter, path(["deleteAfter"]));
      if (!end.ok) return end;
      if (current.value >= end.value) toDelete.push(ids);
    }
  }
  return ok({ toClose, toDelete });
}

export type GalleryLifecycleStatus =
  "open" | "closed" | "restored" | "photos_deleted";

/**
 * The status the admin sees (F-21 AC-045): open, closed, restored (open after
 * a restoring) or photos deleted; `undefined` when no gallery is published.
 */
export function galleryLifecycleStatus(
  gallery: GalleryDates,
  status: BookingStatus,
): GalleryLifecycleStatus | undefined {
  if (!gallery.publishedAt) return undefined;
  if (gallery.photosDeletedAt || status === "expired") return "photos_deleted";
  if (status === "closed") return "closed";
  if (OPEN_STATUSES.includes(status)) {
    return gallery.reopenedUntil ? "restored" : "open";
  }
  return undefined;
}
