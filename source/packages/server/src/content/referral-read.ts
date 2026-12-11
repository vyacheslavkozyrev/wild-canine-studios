import {
  referredBookingLine,
  resolveReferralCode,
  summarizeReferrer,
  type PayoutDocument,
  type ReferralShareDocument,
  type ReferredBookingLine,
  type ReferrerDocument,
  type ReferrerSummary,
} from "@wcs/core";
import type { ReferredBooking, Repositories } from "../repositories/types.js";
import { guarded, required, type ReadError } from "./read-result.js";

// The read functions of the Referrals section (F-13 AC-006, AC-009, AC-010,
// AC-011) and the public code check. Each returns the data or a typed error
// and never throws. `invalid_amount` means the stored amounts cannot be
// added up ("cannot compute"); it never carries a value.

export type ReferralReadError = ReadError | { readonly code: "invalid_amount" };

export type ReferralReadResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: ReferralReadError };

/** A referrer with what the list shows: earned, paid and owed. */
export interface ReferrerOverview {
  readonly referrer: ReferrerDocument;
  readonly summary: ReferrerSummary;
}

/** A booking that used the referrer's code, with its line. */
export interface ReferredBookingEntry {
  readonly booking: ReferredBooking;
  readonly line: ReferredBookingLine;
}

/** One referrer's page: totals, referred bookings, shares and payouts. */
export interface ReferrerDetail extends ReferrerOverview {
  readonly bookings: readonly ReferredBookingEntry[];
  /** Newest earned first. */
  readonly shares: readonly ReferralShareDocument[];
  /** Newest paid first. */
  readonly payouts: readonly PayoutDocument[];
}

export interface AdminReferralReader {
  /** Every referrer, active or not, in name order, with their totals. */
  referrers(): Promise<ReferralReadResult<readonly ReferrerOverview[]>>;
  /** One referrer with referred bookings, shares and payouts. */
  referrer(id: string): Promise<ReferralReadResult<ReferrerDetail>>;
}

/** What the public form learns about a code: nothing about the referrer. */
export type ReferralCodeCheck =
  | { readonly valid: true; readonly discountPercent: number }
  | { readonly valid: false };

export interface PublicReferralReader {
  checkReferralCode(
    code: string,
  ): Promise<
    | { readonly ok: true; readonly value: ReferralCodeCheck }
    | { readonly ok: false; readonly error: ReadError }
  >;
}

export function createAdminReferralReader(
  repositories: Repositories,
): AdminReferralReader {
  const { referrers, referralShares, payouts, referredBookings } = repositories;

  async function totals(referrer: ReferrerDocument): Promise<
    ReferralReadResult<{
      summary: ReferrerSummary;
      shares: readonly ReferralShareDocument[];
      payouts: readonly PayoutDocument[];
    }>
  > {
    const shares = await guarded("referralShare", () =>
      referralShares.listByReferrer(referrer.id),
    );
    if (!shares.ok) return shares;
    const paid = await guarded("payout", () =>
      payouts.listByReferrer(referrer.id),
    );
    if (!paid.ok) return paid;
    const summary = summarizeReferrer(referrer, shares.value, paid.value);
    if (!summary.ok) return { ok: false, error: { code: "invalid_amount" } };
    return {
      ok: true,
      value: {
        summary: summary.value,
        shares: shares.value,
        payouts: paid.value,
      },
    };
  }

  return {
    // The repository lists by name (ignoring case), then by id.
    referrers: async () => {
      const stored = await guarded("referrer", () => referrers.list());
      if (!stored.ok) return stored;
      const overviews: ReferrerOverview[] = [];
      for (const referrer of stored.value) {
        const found = await totals(referrer);
        if (!found.ok) return found;
        overviews.push({ referrer, summary: found.value.summary });
      }
      return { ok: true, value: overviews };
    },
    referrer: async (id) => {
      const referrer = await required("referrer", () => referrers.get(id));
      if (!referrer.ok) return referrer;
      const found = await totals(referrer.value);
      if (!found.ok) return found;
      const referred = await guarded("referredBooking", () =>
        referredBookings.listByReferrer(id),
      );
      if (!referred.ok) return referred;
      // Newest request first, then by id, whatever order the port gives.
      const newestFirst = [...referred.value].sort(
        (a, b) =>
          (a.requestedAt < b.requestedAt
            ? 1
            : a.requestedAt > b.requestedAt
              ? -1
              : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
      );
      const bookings = newestFirst.map((booking) => ({
        booking,
        line: referredBookingLine(
          booking,
          found.value.shares.find((share) => share.bookingId === booking.id),
        ),
      }));
      return {
        ok: true,
        value: {
          referrer: referrer.value,
          summary: found.value.summary,
          bookings,
          shares: found.value.shares,
          payouts: found.value.payouts,
        },
      };
    },
  };
}

export function createPublicReferralReader(
  repositories: Repositories,
): PublicReferralReader {
  const { referrers, pricingSettings } = repositories;
  return {
    // Only an active referrer's code is valid; an unknown, a turned-off and a
    // blank code give the same answer. The code is never logged.
    checkReferralCode: async (code) => {
      const stored = await guarded("referrer", () => referrers.list());
      if (!stored.ok) return stored;
      const settings = await required("pricingSettings", () =>
        pricingSettings.get(),
      );
      if (!settings.ok) return settings;
      const resolved = resolveReferralCode(code, stored.value, settings.value);
      if (!resolved.ok || resolved.value === undefined) {
        return { ok: true, value: { valid: false } };
      }
      return {
        ok: true,
        value: {
          valid: true,
          discountPercent: resolved.value.referral.discountPercent,
        },
      };
    },
  };
}
