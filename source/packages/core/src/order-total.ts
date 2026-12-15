import type { BookingTerms, OrderTotals } from "./entities.js";
import { isWholeCents, percentOfCents } from "./money.js";
import { err, ok, type Result } from "./result.js";

export interface OrderTotalsInput {
  /** The booking's terms: the prices in force when it was requested. */
  readonly terms: Pick<
    BookingTerms,
    "priceCents" | "photoCount" | "extraPhotoCents" | "referralDiscountPercent"
  >;
  /** Whether the booking has a referral; only then is the discount taken. */
  readonly referred: boolean;
  readonly selectedPhotoCount: number;
  /**
   * The amount of the booking's deposit payment; the deposit actually paid is
   * credited, never the current setting, which may have changed since.
   */
  readonly depositPaidCents: number;
}

function isWholeCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

/** The selected photos above the service's photo count; never below zero. */
export function countExtraPhotos(
  photoCount: number,
  selectedPhotoCount: number,
): Result<number> {
  if (!isWholeCount(photoCount)) return err("invalid_count", ["photoCount"]);
  if (!isWholeCount(selectedPhotoCount)) {
    return err("invalid_count", ["selectedPhotoCount"]);
  }
  return ok(Math.max(0, selectedPhotoCount - photoCount));
}

/**
 * The totals of an order in cents: balance = service − referral discount −
 * deposit + extras, all from the booking's terms, never from the live catalog
 * (F-11 D1). Only the service price is discounted, and only for a referred
 * booking; the deposit credited is the amount the client paid.
 */
export function computeOrderTotals(
  input: OrderTotalsInput,
): Result<OrderTotals> {
  const { terms, referred, selectedPhotoCount, depositPaidCents } = input;
  const serviceCents = terms.priceCents;
  if (!isWholeCents(serviceCents)) {
    return err("invalid_amount", ["terms", "priceCents"]);
  }
  if (!isWholeCents(depositPaidCents)) {
    return err("invalid_amount", ["depositPaidCents"]);
  }
  if (!isWholeCents(terms.extraPhotoCents)) {
    return err("invalid_amount", ["terms", "extraPhotoCents"]);
  }
  if (!isWholeCount(terms.photoCount)) {
    return err("invalid_count", ["terms", "photoCount"]);
  }
  const extraCount = countExtraPhotos(terms.photoCount, selectedPhotoCount);
  if (!extraCount.ok) return extraCount;
  const discount = percentOfCents(
    serviceCents,
    referred ? terms.referralDiscountPercent : 0,
    { percent: ["terms", "referralDiscountPercent"] },
  );
  if (!discount.ok) return discount;
  const extrasCents = extraCount.value * terms.extraPhotoCents;
  if (!Number.isSafeInteger(extrasCents)) {
    return err("invalid_amount", ["selectedPhotoCount"]);
  }
  const balanceCents =
    serviceCents - discount.value - depositPaidCents + extrasCents;
  if (balanceCents < 0) {
    return err("price_below_deposit", ["terms", "priceCents"]);
  }
  if (!isWholeCents(balanceCents)) {
    return err("invalid_amount", ["selectedPhotoCount"]);
  }
  return ok({
    serviceCents,
    referralDiscountCents: discount.value,
    depositCreditedCents: depositPaidCents,
    extrasCents,
    balanceCents,
  });
}

/** The smallest amount Stripe charges in USD, in cents; a balance under it is not payable online (F-19 D5). */
export const STRIPE_MIN_CHARGE_CENTS = 50;

export type PayableBalance =
  | { readonly kind: "pay"; readonly cents: number }
  | { readonly kind: "confirm" }
  | { readonly kind: "too_small"; readonly cents: number };

/**
 * What the client can do with a balance (F-19 D5): pay it, confirm without
 * paying when it is 0, or be refused when it is above 0 but under the
 * smallest amount Stripe charges. The minimum is passed in by the caller.
 */
export function payableBalance(
  totals: Pick<OrderTotals, "balanceCents">,
  minChargeCents: number,
): Result<PayableBalance> {
  if (!isWholeCents(totals.balanceCents)) {
    return err("invalid_amount", ["balanceCents"]);
  }
  if (!isWholeCents(minChargeCents)) {
    return err("invalid_amount", ["minChargeCents"]);
  }
  if (totals.balanceCents === 0) return ok({ kind: "confirm" });
  if (totals.balanceCents < minChargeCents) {
    return ok({ kind: "too_small", cents: totals.balanceCents });
  }
  return ok({ kind: "pay", cents: totals.balanceCents });
}
