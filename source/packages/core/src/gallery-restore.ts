import type {
  BookingStatus,
  Instant,
  PricingSettings,
  SessionGallery,
} from "./entities.js";
import { reopenedUntil } from "./gallery.js";
import { isTime } from "./booking-transitions.js";
import { err, ok, type Result } from "./result.js";

type RestoreGallery = Pick<
  SessionGallery,
  "publishedAt" | "closesAt" | "reopenedUntil" | "deleteAfter"
> & {
  readonly photosDeletedAt?: Instant | undefined;
};

const OPEN_STATUSES: readonly BookingStatus[] = ["gallery_open", "delivered"];

/** Why a verified restoring payment changes nothing (F-21 AC-027). */
export type RestoringRecordOnlyReason = "gallery_open" | "photos_deleted";

export type RestoringPaymentOutcome =
  | { readonly action: "reopen"; readonly reopenedUntil: Instant }
  | {
      readonly action: "record_only";
      readonly reason: RestoringRecordOnlyReason;
    };

function stored(gallery: RestoreGallery, now: number): Result<boolean> {
  if (!isTime(gallery.deleteAfter)) return err("invalid_time", ["deleteAfter"]);
  return ok(!gallery.photosDeletedAt && now < gallery.deleteAfter.getTime());
}

/** Restorable: closed, photos still stored, before `deleteAfter` (F-21 AC-026). */
export function canRestore(
  gallery: RestoreGallery,
  status: BookingStatus,
  now: Instant,
): Result<boolean> {
  if (!isTime(now)) return err("invalid_time", ["now"]);
  const present = stored(gallery, now.getTime());
  return present.ok ? ok(status === "closed" && present.value) : present;
}

/**
 * What a verified restoring payment at `paidAt` does (F-21 AC-021, AC-027):
 * reopen a closed gallery whose photos are stored, else record it only, with
 * the reason `gallery_open` or `photos_deleted`.
 */
export function classifyRestoringPayment(
  gallery: RestoreGallery,
  status: BookingStatus,
  settings: Pick<PricingSettings, "reopenDays">,
  paidAt: Instant,
): Result<RestoringPaymentOutcome> {
  if (!isTime(paidAt)) return err("invalid_time", ["paidAt"]);
  const present = stored(gallery, paidAt.getTime());
  if (!present.ok) return present;
  const deleted =
    status === "expired" ||
    Boolean(gallery.photosDeletedAt) ||
    (status === "closed" && !present.value);
  if (deleted) return ok({ action: "record_only", reason: "photos_deleted" });
  if (OPEN_STATUSES.includes(status)) {
    return ok({ action: "record_only", reason: "gallery_open" });
  }
  const until = reopenedUntil(gallery, status, settings, paidAt);
  return until.ok
    ? ok({ action: "reopen", reopenedUntil: until.value })
    : until;
}
