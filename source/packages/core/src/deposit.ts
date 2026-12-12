import { depositDue } from "./booking-terms.js";
import type { Booking, BookingStatus, Cents, Instant } from "./entities.js";
import { err, ok, type Result } from "./result.js";

// The money rules of the deposit (F-16): what the Checkout Session asks for,
// what a verified payment does to the booking, and what the pay page shows.
// The amount is always the one in the booking's terms, never the live setting.

type DepositBooking = Pick<Booking, "status" | "terms">;

/** The Checkout Session of a deposit: the amount from the booking's terms. */
export interface DepositCheckout {
  readonly amountCents: Cents;
  readonly currency: "usd";
}

export function depositCheckout(
  booking: Pick<Booking, "terms">,
): Result<DepositCheckout> {
  const due = depositDue(booking.terms);
  if (!due.ok) return due;
  if (due.value <= 0) return err("invalid_amount", ["terms", "depositCents"]);
  return ok({ amountCents: due.value, currency: "usd" });
}

/** What a verified deposit payment does to its booking. */
export type DepositPaymentAction =
  /** Awaiting the deposit and the amount is right: confirm the booking. */
  | { readonly kind: "confirm" }
  /** Expired, declined or cancelled: the deposit is owed back in full (D2). */
  | { readonly kind: "refund"; readonly amountCents: Cents }
  /** Awaiting the deposit but the amount differs: report it, change nothing. */
  | { readonly kind: "amount_mismatch" }
  /** Nothing to do (already confirmed, or not awaiting a deposit). */
  | { readonly kind: "ignore" };

const REFUNDED_STATUSES: readonly BookingStatus[] = [
  "expired",
  "declined",
  "cancelled_by_client",
  "cancelled_by_studio",
];

export function classifyDepositPayment(
  booking: DepositBooking,
  paid: { readonly amountCents: Cents },
): DepositPaymentAction {
  if (REFUNDED_STATUSES.includes(booking.status)) {
    return { kind: "refund", amountCents: paid.amountCents };
  }
  if (booking.status !== "awaiting_deposit") return { kind: "ignore" };
  return paid.amountCents === booking.terms.depositCents
    ? { kind: "confirm" }
    : { kind: "amount_mismatch" };
}

export type PayPageState = "open" | "expired" | "paid" | "not_found";

const PAID_STATUSES: readonly BookingStatus[] = [
  "confirmed",
  "in_editing",
  "gallery_open",
  "delivered",
  "closed",
];

/** Which page `/pay/<token>` shows; a missing booking is `not_found`. */
export function payPageState(
  booking: Pick<Booking, "status" | "depositDeadline"> | undefined,
  now: Instant,
): PayPageState {
  if (!booking) return "not_found";
  if (PAID_STATUSES.includes(booking.status)) return "paid";
  if (booking.status === "expired") return "expired";
  if (booking.status !== "awaiting_deposit") return "not_found";
  const deadline = booking.depositDeadline;
  return deadline && now.getTime() < deadline.getTime() ? "open" : "expired";
}
