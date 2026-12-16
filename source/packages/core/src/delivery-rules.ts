import type { CalendarDate } from "./calendar.js";
import type { BookingStatus, Instant, SessionGallery } from "./entities.js";
import { isGalleryOpen } from "./gallery.js";
import { err, ok, type Result } from "./result.js";

export const ZIP_STATES = ["none", "preparing", "ready", "failed"] as const;

export type ZipState = (typeof ZIP_STATES)[number];

/** The fixed list of zip failure codes; never free text (F-20 AC-018). */
export const ZIP_FAILURE_REASONS = [
  "original_missing",
  "storage_error",
  "unexpected",
] as const;

export type ZipFailureReason = (typeof ZIP_FAILURE_REASONS)[number];

export type DownloadDecision = "allowed" | "not_paid" | "gallery_closed";

/**
 * Whether the order's photos may be downloaded at `now`: the order is paid and
 * the gallery is open (before `reopenedUntil` or else `closesAt`); refused from
 * the instant it closes (F-20 D2, AC-006 to AC-008).
 */
export function canDownload(
  order: { readonly status: string },
  gallery: Pick<
    SessionGallery,
    "publishedAt" | "closesAt" | "reopenedUntil" | "deleteAfter"
  >,
  bookingStatus: BookingStatus,
  now: Instant,
): DownloadDecision {
  if (order.status !== "paid") return "not_paid";
  const open = isGalleryOpen(gallery, bookingStatus, now);
  return open.ok && open.value ? "allowed" : "gallery_closed";
}

/** The photos the client may download: the chosen photos of a paid order, else none (F-20 D1, AC-033). */
export function deliveredPhotoIds(order: {
  readonly status: string;
  readonly chosenPhotoIds: readonly string[];
}): readonly string[] {
  return order.status === "paid" ? order.chosenPhotoIds : [];
}

const FALLBACK_NAME = "photo";

function cleanName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? "";
  const cleaned = base
    // eslint-disable-next-line no-control-regex -- control characters are unsafe in a file name
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_")
    .replace(/^[\s.]+|[\s.]+$/g, "");
  return cleaned === "" ? FALLBACK_NAME : cleaned;
}

function withSuffix(name: string, n: number): string {
  const dot = name.lastIndexOf(".");
  return dot > 0
    ? `${name.slice(0, dot)}-${n}${name.slice(dot)}`
    : `${name}-${n}`;
}

/**
 * Names for the zip entries, in the order given: path and unsafe characters
 * removed, a repeated name (compared without case) gets `-2`, `-3`, ...
 * (F-20 AC-014).
 */
export function zipEntryNames(
  photos: readonly { readonly fileName: string }[],
): string[] {
  const used = new Set<string>();
  return photos.map((photo) => {
    const clean = cleanName(photo.fileName);
    let name = clean;
    for (let n = 2; used.has(name.toLowerCase()); n += 1) {
      name = withSuffix(clean, n);
    }
    used.add(name.toLowerCase());
    return name;
  });
}

const ZIP_MOVES: Readonly<Record<ZipState, readonly ZipState[]>> = {
  none: ["preparing"],
  preparing: ["ready", "failed"],
  ready: [],
  failed: ["preparing"],
};

/** Whether the zip may move from `from` to `to`: `failed -> preparing` is the rebuild (F-20 D5). */
export function canMoveZip(from: ZipState, to: ZipState): boolean {
  return ZIP_MOVES[from].includes(to);
}

/** Whether the job has work to do; a zip that is `ready` is never rebuilt (F-20 AC-017). */
export function zipNeedsBuilding(state: ZipState): boolean {
  return state === "preparing";
}

/** The download file name of the zip: the studio and the session date, never client data (F-20 AC-020). */
export function zipDownloadName(sessionDate: CalendarDate): Result<string> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sessionDate)) {
    return err("invalid_date", ["sessionDate"]);
  }
  return ok(`wild-canine-studios-${sessionDate}.zip`);
}
