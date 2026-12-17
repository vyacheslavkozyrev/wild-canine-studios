import {
  changeBooking,
  classifyRestoringPayment,
  type BookingDocument,
  type GalleryDocument,
  type PaymentDocument,
} from "@wcs/core";
import { restorableDatesOf } from "../gallery/closed-offer.js";
import { bookingEntity } from "./booking-entity.js";
import type { GatewayEvent } from "./gateway.js";
import type { StripeEventContext, StripeEventResult } from "./webhook.js";

// The Stripe webhook of F-21, restoring part (AC-022 to AC-029). A verified, paid
// `restoring` session records the payment, then reopens the closed gallery: the
// gallery gets `reopenedUntil` and a `restored` history entry (the payment id
// only), the booking returns to its state before closing. A payment for a
// gallery that is open or whose photos are deleted is recorded, changes nothing
// and is flagged `needsRefund` (never refunded automatically). A repeated event
// or session records one payment and reopens once; a first delivery that stopped
// half way is finished by the retry. Nothing here logs and no result carries a value.

type CheckoutEvent = Extract<GatewayEvent, { kind: "checkout_completed" }>;

const ignored = { status: "ignored" } as const;
const duplicate = { status: "duplicate" } as const;
const unavailable = { status: "unavailable" } as const;
const BY = "payment";

type Step = "done" | "unchanged" | "unavailable";

/** Reopens the gallery and the booking for a recorded payment; each part is skipped when it is already done. */
async function reopen(
  payment: PaymentDocument,
  context: StripeEventContext,
): Promise<Step> {
  const { repositories, now } = context;
  const foundBooking = await repositories.bookings.get(payment.bookingId);
  const foundGallery = await repositories.galleries.getByBooking(
    payment.bookingId,
  );
  const settings = await repositories.pricingSettings.get();
  if (!foundBooking.ok || !foundGallery.ok || !settings.ok)
    return "unavailable";
  const document: BookingDocument | null = foundBooking.value;
  const gallery: GalleryDocument | null = foundGallery.value;
  if (document === null || gallery === null || settings.value === null) {
    return "unavailable";
  }
  const at = now.toISOString();
  const restored = gallery.history.some(
    (entry) => entry.kind === "restored" && entry.paymentId === payment.id,
  );
  let changed = false;
  if (!restored) {
    // A retry classifies at the time the payment was recorded.
    const outcome = classifyRestoringPayment(
      restorableDatesOf(gallery),
      document.status,
      settings.value,
      new Date(payment.at),
    );
    if (!outcome.ok) return "unavailable";
    if (outcome.value.action !== "reopen") return "unchanged";
    const stored = await repositories.galleries.put(
      {
        ...gallery,
        restoring: undefined,
        reopenedUntil: outcome.value.reopenedUntil.toISOString(),
        history: [
          ...gallery.history,
          { kind: "restored", by: BY, at, paymentId: payment.id },
        ],
        updatedAt: at,
        version: gallery.version + 1,
      },
      gallery.version,
    );
    if (!stored.ok) return "unavailable";
    changed = true;
  }
  // The gallery is stored first; a booking still `closed` is moved on a retry.
  if (document.status === "closed") {
    const moved = changeBooking({
      booking: bookingEntity(document),
      event: "restoringPaid",
      actor: "payment",
      now,
    });
    if (!moved.ok) return "unavailable";
    const stored = await repositories.bookings.putIfStatus(
      { ...document, status: moved.value.booking.status, updatedAt: at },
      "closed",
    );
    if (!stored.ok) return "unavailable";
    changed = true;
  }
  return changed ? "done" : "unchanged";
}

/** A paid restoring session. Never changes a state for an unverified event: the caller checked the signature. */
export async function handleRestoring(
  event: CheckoutEvent & { readonly bookingId: string },
  context: StripeEventContext,
): Promise<StripeEventResult> {
  const { repositories, now } = context;
  if (event.currency.toLowerCase() !== "usd") return ignored;
  const found = await repositories.bookings.get(event.bookingId);
  if (!found.ok) return unavailable;
  const document = found.value;
  if (document === null) return ignored;
  const gallery = await repositories.galleries.getByBooking(document.id);
  const settings = await repositories.pricingSettings.get();
  if (!gallery.ok || !settings.ok) return unavailable;
  if (gallery.value === null || settings.value === null) return ignored;

  const paidSession = await repositories.payments.getBySession(event.sessionId);
  if (!paidSession.ok) return unavailable;
  let payment = paidSession.value;
  let recordedNow = false;
  if (payment === null) {
    const outcome = classifyRestoringPayment(
      restorableDatesOf(gallery.value),
      document.status,
      settings.value,
      now,
    );
    if (!outcome.ok) return unavailable;
    const at = now.toISOString();
    const candidate: PaymentDocument = {
      id: context.newId(),
      type: "payment",
      bookingId: document.id,
      kind: "restoring",
      stripeCheckoutSessionId: event.sessionId,
      ...(event.paymentIntentId !== undefined && {
        stripePaymentIntentId: event.paymentIntentId,
      }),
      stripeEventIds: [event.eventId],
      amountCents: event.amountCents,
      status: "succeeded",
      ...(outcome.value.action === "record_only" && {
        needsRefund: outcome.value.reason,
      }),
      at,
      createdAt: at,
      updatedAt: at,
    };
    const stored = await repositories.payments.putIfAbsent(
      candidate,
      event.eventId,
    );
    if (!stored.ok) return unavailable;
    payment = stored.value.payment;
    recordedNow = stored.value.applied;
  }
  if (payment.kind !== "restoring") return ignored;

  if (payment.needsRefund !== undefined) {
    return recordedNow
      ? { status: "processed", outcome: "restoring_refund_needed" }
      : duplicate;
  }
  const step = await reopen(payment, context);
  if (step === "unavailable") return unavailable;
  return step === "done"
    ? { status: "processed", outcome: "restored" }
    : duplicate;
}
