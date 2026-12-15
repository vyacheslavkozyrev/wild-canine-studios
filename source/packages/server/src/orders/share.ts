import {
  balanceShare,
  type BookingDocument,
  type OrderDocument,
  type ReferralShareDocument,
} from "@wcs/core";
import type { Repositories } from "../repositories/types.js";

// The referrer's share of a paid balance (F-19 AC-035 to AC-038). One share per booking, with
// an id made from the booking id, so a retry of a half-finished apply never writes a second.
// Nothing here logs and no result carries a value.

/** The id of the share earned for a booking. */
export const balanceShareId = (bookingId: string): string =>
  `share-${bookingId}`;

/**
 * Writes the share of a paid order when its booking has a referral, and notes a referrer that is
 * no longer stored in the order's history. Returns false only when a store failed, so the caller
 * can answer again later; "no share" is never a failure.
 */
export async function recordBalanceShare(
  order: OrderDocument,
  booking: BookingDocument,
  repositories: Repositories,
): Promise<boolean> {
  const { referral } = booking;
  if (!referral || order.paidAt === undefined) return true;

  const referrer = await repositories.referrers.get(referral.referrerId);
  if (!referrer.ok) return false;
  const result = balanceShare({
    order,
    booking,
    referrer: referrer.value ?? undefined,
    shareId: balanceShareId(order.bookingId),
    paidAt: new Date(order.paidAt),
  });
  if (!result.ok) return false;
  const outcome = result.value;

  if (outcome.kind === "none") {
    if (
      outcome.reason !== "referrer_unknown" ||
      order.history.some((entry) => entry.kind === "share_skipped")
    ) {
      return true;
    }
    const written = await repositories.orders.put(
      {
        ...order,
        history: [
          ...order.history,
          {
            kind: "share_skipped",
            at: order.paidAt,
            reason: "referrer_unknown",
          },
        ],
        version: order.version + 1,
      },
      order.version,
    );
    // A conflict means another run changed the order; its own run notes it.
    return written.ok || written.error.code === "conflict";
  }

  const listed = await repositories.referralShares.listByReferrer(
    outcome.share.referrerId,
  );
  if (!listed.ok) return false;
  if (listed.value.some((share) => share.bookingId === order.bookingId)) {
    return true;
  }
  const document: ReferralShareDocument = {
    ...outcome.share,
    earnedAt: order.paidAt,
    type: "referralShare",
    updatedAt: order.paidAt,
  };
  const appended = await repositories.referralShares.append(document);
  return appended.ok;
}
