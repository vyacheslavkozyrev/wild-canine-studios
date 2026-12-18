import type { Booking, Id, Instant, Release } from "./entities.js";
import { releaseStatus } from "./release.js";

// The missing-signatures panel of the admin dashboard (F-23). The view holds
// no email, signature or release choice, only what the row needs.

export interface MissingSignatureRow {
  readonly bookingId: Id;
  readonly agreedTime?: Instant;
  readonly missing: number;
}

type SignatureBooking = Pick<
  Booking,
  "id" | "status" | "agreedTime" | "childrenFirstNames" | "otherAdults"
>;

/**
 * The approved, not yet shot bookings (awaiting deposit or confirmed) with at
 * least one required signature missing, soonest session first; a booking with
 * no agreed time goes last.
 */
export function missingSignatures(
  bookings: readonly SignatureBooking[],
  releases: readonly Release[],
): MissingSignatureRow[] {
  const rows: MissingSignatureRow[] = [];
  for (const booking of bookings) {
    if (booking.status !== "awaiting_deposit" && booking.status !== "confirmed")
      continue;
    const missing = releaseStatus(booking, releases).signers.filter(
      (signer) => !signer.signed,
    ).length;
    if (missing === 0) continue;
    rows.push({
      bookingId: booking.id,
      ...(booking.agreedTime ? { agreedTime: booking.agreedTime } : {}),
      missing,
    });
  }
  return rows.sort(
    (a, b) =>
      (a.agreedTime?.getTime() ?? Number.POSITIVE_INFINITY) -
      (b.agreedTime?.getTime() ?? Number.POSITIVE_INFINITY),
  );
}
