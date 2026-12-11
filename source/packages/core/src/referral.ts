import type {
  Booking,
  BookingReferral,
  Payout,
  PricingSettings,
  ReferralShare,
  Referrer,
  Service,
} from "./entities.js";
import { priceAfterReferralDiscount } from "./catalog-admin.js";
import { isWholeCents, isWholePercent, percentOfCents } from "./money.js";
import { err, ok, type Result } from "./result.js";
import { isPositiveWhole } from "./validate.js";

const CODE_FORMAT = /^[A-Z0-9-]{3,20}$/;

/** A code as compared: without surrounding spaces and case (` groomer-10 ` → `GROOMER-10`). */
export function normalizeReferralCode(code: string): string {
  return code.trim().toUpperCase();
}

/**
 * Checks a new or changed referrer code: 3 to 20 letters, digits and hyphens,
 * not equal to another referrer's code. Returns the normalised code; errors
 * never carry the code itself (F-04 D6).
 */
export function validateReferralCode(
  code: unknown,
  referrers: readonly Pick<Referrer, "id" | "code">[],
  ownId?: string,
): Result<string> {
  if (typeof code !== "string") return err("referral_code_invalid", ["code"]);
  const normalized = normalizeReferralCode(code);
  if (!CODE_FORMAT.test(normalized)) {
    return err("referral_code_invalid", ["code"]);
  }
  const clash = referrers.some(
    (r) => r.id !== ownId && normalizeReferralCode(r.code) === normalized,
  );
  return clash ? err("referral_code_duplicate", ["code"]) : ok(normalized);
}

export interface ResolvedReferral {
  readonly referrer: Referrer;
  /** Stored on the booking: the referrer and the discount rate right now. */
  readonly referral: BookingReferral;
}

/**
 * Resolves the code given with a request. No code (or only spaces) means no
 * discount; an unknown code or one of an inactive referrer is
 * `referral_code_invalid`.
 */
export function resolveReferralCode(
  code: string | undefined,
  referrers: readonly Referrer[],
  settings: Pick<PricingSettings, "referralDiscountPercent">,
): Result<ResolvedReferral | undefined> {
  if (code === undefined || code.trim() === "") return ok(undefined);
  const normalized = normalizeReferralCode(code);
  const referrer = referrers.find(
    (r) => r.active && normalizeReferralCode(r.code) === normalized,
  );
  if (!referrer) return err("referral_code_invalid", ["referralCode"]);
  return ok({
    referrer,
    referral: {
      referrerId: referrer.id,
      discountPercent: settings.referralDiscountPercent,
    },
  });
}

export interface ReferralShareInput {
  readonly booking: Pick<Booking, "status" | "referral">;
  readonly servicePriceCents: number;
  readonly referrer: Pick<Referrer, "id" | "sharePercent">;
  /** Whether the balance of the booking's order has been paid. */
  readonly balancePaid: boolean;
}

export const NO_SHARE_STATUSES: ReadonlySet<Booking["status"]> = new Set([
  "declined",
  "cancelled_by_client",
  "cancelled_by_studio",
  "expired",
]);

/**
 * The share earned for a booking: the service price after the booking's
 * discount times the referrer's share percent, rounded half up. Zero until the
 * balance is paid, and for a booking that ended without a session.
 */
export function computeReferralShare(
  input: ReferralShareInput,
): Result<number> {
  const { booking, servicePriceCents, referrer, balancePaid } = input;
  const { referral } = booking;
  if (!referral || referral.referrerId !== referrer.id) return ok(0);
  if (!balancePaid || NO_SHARE_STATUSES.has(booking.status)) return ok(0);
  const discount = percentOfCents(servicePriceCents, referral.discountPercent, {
    cents: ["servicePriceCents"],
    percent: ["booking", "referral", "discountPercent"],
  });
  if (!discount.ok) return discount;
  return percentOfCents(
    servicePriceCents - discount.value,
    referrer.sharePercent,
    {
      percent: ["referrer", "sharePercent"],
    },
  );
}

function sumFor(
  referrerId: string,
  items: readonly {
    readonly referrerId: string;
    readonly amountCents: number;
  }[],
  field: string,
): Result<number> {
  let total = 0;
  for (const [index, item] of items.entries()) {
    if (item.referrerId !== referrerId) continue;
    if (!isWholeCents(item.amountCents)) {
      return err("invalid_amount", [field, index, "amountCents"]);
    }
    total += item.amountCents;
    if (!Number.isSafeInteger(total)) {
      return err("invalid_amount", [field, index, "amountCents"]);
    }
  }
  return ok(total);
}

/** Owed to a referrer = their earned shares − their payouts. */
export function computeAmountOwed(
  referrerId: string,
  shares: readonly Pick<ReferralShare, "referrerId" | "amountCents">[],
  payouts: readonly Pick<Payout, "referrerId" | "amountCents">[],
): Result<number> {
  const earned = sumFor(referrerId, shares, "shares");
  if (!earned.ok) return earned;
  const paid = sumFor(referrerId, payouts, "payouts");
  if (!paid.ok) return paid;
  return ok(earned.value - paid.value);
}

/** A payout is a positive whole number of cents, no more than is owed. */
export function validatePayoutAmount(
  amountCents: unknown,
  owedCents: number,
): Result<number> {
  if (!isPositiveWhole(amountCents)) {
    return err("invalid_amount", ["amountCents"]);
  }
  if (!Number.isSafeInteger(owedCents)) {
    return err("invalid_amount", ["owedCents"]);
  }
  if (amountCents > owedCents) {
    return err("payout_exceeds_owed", ["amountCents"]);
  }
  return ok(amountCents);
}

/** The highest discount rate the photographer can set (F-13 D2). */
export const MAX_DISCOUNT_PERCENT = 50;

/**
 * Checks a new referral discount rate (F-13 D2): a whole percent from 0 to 50
 * (`invalid_percent`), and every service, active or not, keeps its price after
 * the discount at or above the deposit, else `price_below_deposit` with the
 * path `["services", <id>, "priceCents"]` of the first such service in sort
 * order.
 */
export function validateDiscountRate(
  percent: unknown,
  services: readonly Pick<Service, "id" | "priceCents" | "sortOrder">[],
  settings: Pick<PricingSettings, "depositCents">,
): Result<number> {
  if (!isWholePercent(percent) || percent > MAX_DISCOUNT_PERCENT) {
    return err("invalid_percent", ["referralDiscountPercent"]);
  }
  const ordered = [...services].sort((a, b) => a.sortOrder - b.sortOrder);
  for (const service of ordered) {
    const path = ["services", service.id, "priceCents"];
    const discounted = priceAfterReferralDiscount(service.priceCents, percent, {
      cents: path,
      percent: ["referralDiscountPercent"],
    });
    if (!discounted.ok) return discounted;
    if (discounted.value < settings.depositCents) {
      return err("price_below_deposit", path);
    }
  }
  return ok(percent);
}
