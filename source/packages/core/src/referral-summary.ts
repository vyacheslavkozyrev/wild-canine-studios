import {
  NO_SHARE_STATUSES,
  computeAmountOwed,
  type ReferralShareInput,
} from "./referral";
import type {
  ReferralShareDocument,
  ReferrerDocument,
} from "./referral-documents";
import type { PayoutDocument } from "./referral-documents";
import { ok, type Result } from "./result";

// The summaries the Referrals section shows (F-13): what a referrer earned,
// was paid and is owed, and one line per referred booking.

export interface ReferrerSummary {
  readonly earnedCents: number;
  readonly paidCents: number;
  readonly owedCents: number;
}

/** Earned shares, paid payouts and the amount owed, in cents. */
export function summarizeReferrer(
  referrer: Pick<ReferrerDocument, "id">,
  shares: readonly Pick<ReferralShareDocument, "referrerId" | "amountCents">[],
  payouts: readonly Pick<PayoutDocument, "referrerId" | "amountCents">[],
): Result<ReferrerSummary> {
  const owed = computeAmountOwed(referrer.id, shares, payouts);
  if (!owed.ok) return owed;
  const earned = computeAmountOwed(referrer.id, shares, []);
  if (!earned.ok) return earned;
  return ok({
    earnedCents: earned.value,
    paidCents: earned.value - owed.value,
    owedCents: owed.value,
  });
}

export type ReferredBookingLine =
  | { readonly kind: "earned"; readonly amountCents: number }
  | { readonly kind: "not_earned_yet" }
  | { readonly kind: "no_share" };

/**
 * The line for a referred booking: the share when one is recorded, "no share"
 * for a booking that ended without a session, otherwise "not earned yet"
 * (the rule of `computeReferralShare`).
 */
export function referredBookingLine(
  booking: Pick<ReferralShareInput["booking"], "status">,
  share: Pick<ReferralShareDocument, "amountCents"> | undefined,
): ReferredBookingLine {
  if (share) return { kind: "earned", amountCents: share.amountCents };
  return NO_SHARE_STATUSES.has(booking.status)
    ? { kind: "no_share" }
    : { kind: "not_earned_yet" };
}
