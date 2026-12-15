import { computeReferralShare } from "./referral.js";
import type { Booking, Referrer, ReferralShare } from "./entities.js";
import type { OrderDocument } from "./order-documents.js";
import { err, ok, type Result } from "./result.js";

// The referrer's share when an order's balance is paid (F-19). Pure: the
// caller passes the booking, the referrer found now, the new share id and the
// time of payment.

export interface BalanceShareInput {
  readonly order: OrderDocument;
  readonly booking: Pick<Booking, "status" | "referral">;
  /** The referrer as stored when the balance is paid; absent when unknown. */
  readonly referrer: Pick<Referrer, "id" | "sharePercent"> | undefined;
  readonly shareId: string;
  readonly paidAt: Date;
}

/** What the paid balance earns: a share, or a reason there is none. */
export type BalanceShare =
  | { readonly kind: "share"; readonly share: ReferralShare }
  | {
      readonly kind: "none";
      readonly reason: "no_referral" | "referrer_unknown" | "no_share";
    };

/**
 * One share for a paid order: the order's frozen service price after the
 * booking's discount times the referrer's percent now, rounded half up. None
 * without a referral, with an unknown referrer, for an unpaid order or a
 * booking that ended without a session. Never the live catalog price.
 */
export function balanceShare(input: BalanceShareInput): Result<BalanceShare> {
  const { order, booking, referrer, shareId, paidAt } = input;
  if (!booking.referral) return ok({ kind: "none", reason: "no_referral" });
  if (!referrer || referrer.id !== booking.referral.referrerId) {
    return ok({ kind: "none", reason: "referrer_unknown" });
  }
  if (order.status !== "paid" || !order.frozen) {
    return ok({ kind: "none", reason: "no_share" });
  }
  const amount = computeReferralShare({
    booking,
    servicePriceCents: order.frozen.totals.serviceCents,
    referrer,
    balancePaid: true,
  });
  if (!amount.ok) return err(amount.error.code, amount.error.path);
  if (amount.value === 0) return ok({ kind: "none", reason: "no_share" });
  return ok({
    kind: "share",
    share: {
      id: shareId,
      referrerId: referrer.id,
      bookingId: order.bookingId,
      amountCents: amount.value,
      earnedAt: paidAt,
    },
  });
}
