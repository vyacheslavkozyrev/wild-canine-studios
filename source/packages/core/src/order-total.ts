import type {
  BookingReferral,
  OrderTotals,
  PricingSettings,
  Service,
} from "./entities";
import { isWholeCents, percentOfCents } from "./money";
import { err, ok, type Result } from "./result";

export interface OrderTotalsInput {
  readonly service: Pick<Service, "priceCents" | "photoCount">;
  /** The referral stored on the booking, with its rate at request time. */
  readonly referral?: Pick<BookingReferral, "discountPercent">;
  readonly selectedPhotoCount: number;
  /**
   * The amount of the booking's deposit payment; the deposit actually paid is
   * credited, never the current setting, which may have changed since.
   */
  readonly depositPaidCents: number;
  readonly settings: Pick<PricingSettings, "extraPhotoCents">;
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
 * deposit + extras. Only the service price is discounted, at the rate stored
 * on the booking, never at the current setting; the deposit credited is the
 * amount the client paid.
 */
export function computeOrderTotals(
  input: OrderTotalsInput,
): Result<OrderTotals> {
  const { service, referral, selectedPhotoCount, depositPaidCents, settings } =
    input;
  const serviceCents = service.priceCents;
  if (!isWholeCents(serviceCents)) {
    return err("invalid_amount", ["service", "priceCents"]);
  }
  if (!isWholeCents(depositPaidCents)) {
    return err("invalid_amount", ["depositPaidCents"]);
  }
  if (!isWholeCents(settings.extraPhotoCents)) {
    return err("invalid_amount", ["settings", "extraPhotoCents"]);
  }
  const extraCount = countExtraPhotos(service.photoCount, selectedPhotoCount);
  if (!extraCount.ok) return extraCount;
  const discount = percentOfCents(
    serviceCents,
    referral?.discountPercent ?? 0,
    {
      percent: ["referral", "discountPercent"],
    },
  );
  if (!discount.ok) return discount;
  const extrasCents = extraCount.value * settings.extraPhotoCents;
  if (!Number.isSafeInteger(extrasCents)) {
    return err("invalid_amount", ["selectedPhotoCount"]);
  }
  const balanceCents =
    serviceCents - discount.value - depositPaidCents + extrasCents;
  if (balanceCents < 0) {
    return err("price_below_deposit", ["service", "priceCents"]);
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
