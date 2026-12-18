import { studioDateOf } from "./calendar.js";
import type {
  Cents,
  Id,
  Instant,
  Payment,
  PaymentKind,
  Payout,
  ReferralShare,
  Referrer,
} from "./entities.js";
import { computeAmountOwed } from "./referral.js";

// The money panels of the admin dashboard (F-23). Time is always passed in;
// nothing here reads the clock. Amounts are the ones recorded with each
// payment, so a pricing change moves no figure (AC-019).

/** The "last 30 days" window of the payments panel (AC-016). */
export const PAYMENT_WINDOW_DAYS = 30;

/** The most referrers the panel lists; the rest are "and N more" (AC-022). */
export const REFERRAL_ROWS_SHOWN = 10;

const DAY_MS = 24 * 60 * 60 * 1000;

export type ReceivedKind = Exclude<PaymentKind, "refund">;

export interface PaymentPeriodTotals {
  readonly deposit: Cents;
  readonly balance: Cents;
  readonly restoring: Cents;
  readonly receivedCents: Cents;
  readonly refundedCents: Cents;
  readonly netCents: Cents;
}

export interface NeedsRefundRow {
  readonly paymentId: Id;
  readonly bookingId: Id;
  readonly amountCents: Cents;
}

export interface PaymentTotals {
  readonly month: PaymentPeriodTotals;
  readonly last30Days: PaymentPeriodTotals;
  readonly needsRefund: readonly NeedsRefundRow[];
}

type PaymentInput = Pick<
  Payment,
  "id" | "bookingId" | "kind" | "amountCents" | "status" | "at"
> & { readonly needsRefund?: string | undefined };

function emptyTotals(): Record<ReceivedKind | "refund", Cents> {
  return { deposit: 0, balance: 0, restoring: 0, refund: 0 };
}

function periodTotals(
  sums: Record<ReceivedKind | "refund", Cents>,
): PaymentPeriodTotals {
  const receivedCents = sums.deposit + sums.balance + sums.restoring;
  return {
    deposit: sums.deposit,
    balance: sums.balance,
    restoring: sums.restoring,
    receivedCents,
    refundedCents: sums.refund,
    netCents: receivedCents - sums.refund,
  };
}

/**
 * The received money per kind, the refunds and the net, for the current
 * Chicago calendar month and the last 30 days. Only succeeded payments count;
 * each is placed by its recorded time in Chicago time. A restoring payment
 * flagged `needsRefund` still counts as received and is also listed.
 */
export function paymentTotals(
  payments: readonly PaymentInput[],
  now: Instant,
): PaymentTotals {
  const today = studioDateOf(now);
  const month = today.ok ? today.value.slice(0, 7) : undefined;
  const nowMs = now.getTime();
  const monthSums = emptyTotals();
  const windowSums = emptyTotals();
  const needsRefund: NeedsRefundRow[] = [];
  for (const payment of payments) {
    if (payment.status !== "succeeded") continue;
    if (payment.needsRefund !== undefined) {
      needsRefund.push({
        paymentId: payment.id,
        bookingId: payment.bookingId,
        amountCents: payment.amountCents,
      });
    }
    const date = studioDateOf(payment.at);
    if (month !== undefined && date.ok && date.value.slice(0, 7) === month) {
      monthSums[payment.kind] += payment.amountCents;
    }
    const age = nowMs - payment.at.getTime();
    if (age >= 0 && age < PAYMENT_WINDOW_DAYS * DAY_MS) {
      windowSums[payment.kind] += payment.amountCents;
    }
  }
  return {
    month: periodTotals(monthSums),
    last30Days: periodTotals(windowSums),
    needsRefund,
  };
}

export interface ReferralOwedRow {
  readonly referrerId: Id;
  readonly name: string;
  readonly owedCents: Cents;
}

export interface ReferralOwed {
  readonly totalOwedCents: Cents;
  /** Every referrer with a positive balance, largest first. */
  readonly rows: readonly ReferralOwedRow[];
  /** The first `REFERRAL_ROWS_SHOWN` rows. */
  readonly shown: readonly ReferralOwedRow[];
  /** How many more rows there are than are shown. */
  readonly more: number;
}

/**
 * What the studio owes its referrers: all shares earned minus all payouts
 * recorded, and the referrers with a positive balance, largest first (ties
 * by name). A balance of zero is not listed.
 */
export function referralOwed(
  shares: readonly Pick<ReferralShare, "referrerId" | "amountCents">[],
  payouts: readonly Pick<Payout, "referrerId" | "amountCents">[],
  referrers: readonly Pick<Referrer, "id" | "name">[],
): ReferralOwed {
  const rows: ReferralOwedRow[] = [];
  for (const referrer of referrers) {
    const owed = computeAmountOwed(referrer.id, shares, payouts);
    if (owed.ok && owed.value > 0) {
      rows.push({
        referrerId: referrer.id,
        name: referrer.name,
        owedCents: owed.value,
      });
    }
  }
  rows.sort(
    (a, b) =>
      b.owedCents - a.owedCents ||
      (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) ||
      (a.referrerId < b.referrerId ? -1 : 1),
  );
  const earned = shares.reduce((sum, share) => sum + share.amountCents, 0);
  const paid = payouts.reduce((sum, payout) => sum + payout.amountCents, 0);
  return {
    totalOwedCents: earned - paid,
    rows,
    shown: rows.slice(0, REFERRAL_ROWS_SHOWN),
    more: Math.max(0, rows.length - REFERRAL_ROWS_SHOWN),
  };
}
