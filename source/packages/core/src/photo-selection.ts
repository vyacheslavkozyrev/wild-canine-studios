import type { BookingTerms } from "./entities.js";
import { err, ok, type Result } from "./result.js";

function isWholeCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

/**
 * The number of photos the client must select before paying (F-19 D1): the
 * service's included count, or every ready photo when there are fewer.
 */
export function selectionRequirement(
  photoCount: number,
  readyPhotoCount: number,
): Result<number> {
  if (!isWholeCount(photoCount)) return err("invalid_count", ["photoCount"]);
  if (!isWholeCount(readyPhotoCount)) {
    return err("invalid_count", ["readyPhotoCount"]);
  }
  return ok(Math.min(photoCount, readyPhotoCount));
}

export interface PayCheck {
  readonly allowed: boolean;
  /** How many more photos are needed; 0 when payment is allowed. */
  readonly missing: number;
}

/** Whether the selection is enough to pay, and how many photos are missing. */
export function canPay(
  selectedCount: number,
  needed: number,
): Result<PayCheck> {
  if (!isWholeCount(selectedCount)) {
    return err("invalid_count", ["selectedCount"]);
  }
  if (!isWholeCount(needed)) return err("invalid_count", ["needed"]);
  const missing = Math.max(0, needed - selectedCount);
  return ok({ allowed: missing === 0, missing });
}

export interface SelectionCounts {
  readonly included: number;
  readonly extras: number;
}

/** The selected photos split into included and extras, from the booking's terms. */
export function selectionCounts(
  terms: Pick<BookingTerms, "photoCount">,
  selectedCount: number,
): Result<SelectionCounts> {
  if (!isWholeCount(terms.photoCount)) {
    return err("invalid_count", ["terms", "photoCount"]);
  }
  if (!isWholeCount(selectedCount)) {
    return err("invalid_count", ["selectedCount"]);
  }
  return ok({
    included: Math.min(terms.photoCount, selectedCount),
    extras: Math.max(0, selectedCount - terms.photoCount),
  });
}
