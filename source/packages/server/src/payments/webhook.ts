import {
  changeBooking,
  classifyDepositPayment,
  type BookingDocument,
  type PaymentDocument,
} from "@wcs/core";
import type { Revalidate } from "../content/change.js";
import type { EmailService } from "../email/send.js";
import {
  notConfiguredDeliveryZipQueue,
  type DeliveryZipQueue,
} from "../delivery/queue.js";
import type { Repositories } from "../repositories/types.js";
import { applyBalancePayment } from "../orders/apply-payment.js";
import { bookingEntity } from "./booking-entity.js";
import type { GatewayEvent, PaymentGateway } from "./gateway.js";
import { bookBookingSlot } from "./slot.js";
import { handleRestoring } from "./webhook-restoring.js";
import { handleRefundEvent } from "./webhook-refund.js";

// The Stripe webhook of F-16, deposit part (AC-020 to AC-024). The route
// passes the raw body and the signature header; only a verified event is read.
// A payment changes a booking only here, only through `changeBooking`, and a
// repeated event changes nothing: the Stripe event id is a unique key of the
// payment repository. Nothing here logs and no result carries a value: the
// booking holds a person's data.

export type StripeEventResult =
  | {
      readonly status: "processed";
      /** What the event did; `amount_mismatch` and `refund_failed` are for the photographer to see. */
      readonly outcome:
        | "confirmed"
        | "refund_requested"
        | "refund_succeeded"
        | "refund_failed"
        | "amount_mismatch"
        | "balance_paid"
        | "balance_refused"
        | "restored"
        | "restoring_refund_needed";
    }
  | { readonly status: "duplicate" }
  | { readonly status: "ignored" }
  | { readonly status: "invalid_signature" }
  | { readonly status: "not_configured" }
  | { readonly status: "unavailable" };

export interface StripeEventContext {
  readonly repositories: Repositories;
  readonly gateway: PaymentGateway;
  readonly email: Pick<EmailService, "sendEmail">;
  /** The zip queue of F-20; without it a paid order's zip stays `preparing`. */
  readonly zipQueue?: DeliveryZipQueue;
  /** Origin of the delivery email links; defaults to the studio settings. */
  readonly siteUrl?: string;
  readonly linkSecret?: string;
  readonly now: Date;
  readonly newId: () => string;
  readonly revalidate?: Revalidate;
}

type CheckoutEvent = Extract<GatewayEvent, { kind: "checkout_completed" }>;

const ignored = { status: "ignored" } as const;
const duplicate = { status: "duplicate" } as const;
const unavailable = { status: "unavailable" } as const;

/**
 * The refund payment of a deposit has a fixed id, so a retry finds it. A new
 * attempt after a refund Stripe answered as failed has the number appended
 * (`refund-<id>`, `refund-<id>-2`), so it gets a new idempotency key.
 */
export const refundPaymentId = (
  depositPaymentId: string,
  attempt = 1,
): string =>
  attempt <= 1
    ? `refund-${depositPaymentId}`
    : `refund-${depositPaymentId}-${attempt}`;

const LOCALES = { en: "en-US", es: "es-US" } as const;
const ZONE = "America/Chicago";

const formatPart = (
  instant: string,
  language: "en" | "es",
  options: Intl.DateTimeFormatOptions,
) =>
  new Intl.DateTimeFormat(LOCALES[language], {
    ...options,
    timeZone: ZONE,
  }).format(new Date(instant));

async function sendConfirmations(
  booking: BookingDocument,
  email: Pick<EmailService, "sendEmail">,
): Promise<void> {
  try {
    const { language, agreedTime } = booking;
    const petName = booking.pets[0]?.name;
    const when: Record<string, string> =
      agreedTime === undefined
        ? {}
        : {
            sessionDate: formatPart(agreedTime, language, {
              weekday: "long",
              month: "long",
              day: "numeric",
            }),
            sessionTime: formatPart(agreedTime, language, {
              hour: "numeric",
              minute: "2-digit",
              timeZoneName: "short",
            }),
          };
    const common = {
      clientName: booking.client.name,
      ...(petName !== undefined && { petName }),
      ...when,
    };
    await Promise.allSettled([
      email.sendEmail({
        key: "booking-confirmed",
        language,
        to: booking.client.email,
        data: {
          ...common,
          serviceName: booking.terms.name[language],
          location: booking.location,
        },
      }),
      email.sendEmail({
        key: "booking-confirmed-studio",
        language: "en",
        data: common,
      }),
    ]);
  } catch {
    // The booking is confirmed; a missing email never undoes it (AC-021).
  }
}

async function confirm(
  document: BookingDocument,
  payment: PaymentDocument,
  context: StripeEventContext,
): Promise<StripeEventResult> {
  const { repositories, now } = context;
  const changed = changeBooking({
    booking: bookingEntity(document),
    event: "depositPaid",
    actor: "payment",
    now,
    depositPayment: { id: payment.id, amountCents: payment.amountCents },
  });
  if (!changed.ok) return unavailable;
  const confirmed: BookingDocument = {
    ...document,
    status: changed.value.booking.status,
    ...(changed.value.booking.depositPaymentId !== undefined && {
      depositPaymentId: changed.value.booking.depositPaymentId,
    }),
    updatedAt: now.toISOString(),
  };
  const stored = await repositories.bookings.putIfStatus(
    confirmed,
    document.status,
  );
  // A booking that moved meanwhile is read again when Stripe retries.
  if (!stored.ok) return unavailable;
  if (document.holidaySlot !== undefined) {
    const booked = await bookBookingSlot(
      document.holidaySlot,
      repositories,
      context.revalidate,
    );
    if (!booked) return unavailable;
  }
  await sendConfirmations(confirmed, context.email);
  return { status: "processed", outcome: "confirmed" };
}

/** Books a confirmed booking's slot left held, then sends the messages that run never sent; true when it did. */
async function finishSlot(
  document: BookingDocument,
  context: StripeEventContext,
): Promise<boolean> {
  const { holidaySlot } = document;
  if (holidaySlot === undefined) return false;
  const found = await context.repositories.holidayDates.get(
    holidaySlot.holidayDateId,
  );
  if (!found.ok || found.value === null) return false;
  const slot = found.value.slots.find(
    (s) => s.startTime === holidaySlot.startTime,
  );
  if (slot?.status !== "held") return false;
  const booked = await bookBookingSlot(
    holidaySlot,
    context.repositories,
    context.revalidate,
  );
  if (!booked) return false;
  await sendConfirmations(document, context.email);
  return true;
}

async function refund(
  deposit: PaymentDocument,
  context: StripeEventContext,
): Promise<StripeEventResult> {
  const { repositories, gateway, now } = context;
  const id = refundPaymentId(deposit.id);
  const existing = await repositories.payments.get(id);
  if (!existing.ok) return unavailable;
  if (existing.value !== null) return duplicate;
  const at = now.toISOString();
  const base = {
    id,
    type: "payment",
    bookingId: deposit.bookingId,
    kind: "refund",
    ...(deposit.stripeCheckoutSessionId !== undefined && {
      stripeCheckoutSessionId: deposit.stripeCheckoutSessionId,
    }),
    ...(deposit.stripePaymentIntentId !== undefined && {
      stripePaymentIntentId: deposit.stripePaymentIntentId,
    }),
    stripeEventIds: [],
    amountCents: deposit.amountCents,
    at,
    createdAt: at,
    updatedAt: at,
  } as const;
  // No payment intent: nothing to refund through Stripe; the photographer sees the failed refund.
  if (deposit.stripePaymentIntentId === undefined) {
    const stored = await repositories.payments.put({
      ...base,
      status: "failed",
    });
    return stored.ok
      ? { status: "processed", outcome: "refund_failed" }
      : unavailable;
  }
  const requested = await gateway.refundDeposit({
    paymentId: id,
    paymentIntentId: deposit.stripePaymentIntentId,
    amountCents: deposit.amountCents,
  });
  // A provider problem is retried by Stripe's redelivery.
  if (!requested.ok) return unavailable;
  const stored = await repositories.payments.put({
    ...base,
    stripeRefundId: requested.value.refundId,
    status: requested.value.status,
  });
  return stored.ok
    ? { status: "processed", outcome: "refund_requested" }
    : unavailable;
}

/**
 * A paid session of a balance (F-19). A refused charge (wrong amount, an old session, a booking
 * no longer open) is recorded and answered 200: a retry would be refused the same way.
 */
async function handleBalance(
  event: CheckoutEvent & { readonly bookingId: string },
  context: StripeEventContext,
): Promise<StripeEventResult> {
  const { repositories, now } = context;
  const stored = await repositories.orders.getByBooking(event.bookingId);
  if (!stored.ok) return unavailable;
  if (stored.value === null || stored.value.id !== event.orderId) {
    return ignored;
  }
  const result = await applyBalancePayment(
    event.bookingId,
    {
      kind: "stripe",
      sessionId: event.sessionId,
      amountCents: event.amountCents,
      currency: event.currency,
      paymentIntentId: event.paymentIntentId,
      eventId: event.eventId,
    },
    {
      repositories,
      now,
      email: context.email,
      siteUrl: context.siteUrl,
      linkSecret: context.linkSecret,
      zipQueue: context.zipQueue ?? notConfiguredDeliveryZipQueue,
    },
  );
  if (result.kind === "unavailable") return unavailable;
  if (result.kind === "rejected") {
    return { status: "processed", outcome: "balance_refused" };
  }
  return result.changed
    ? { status: "processed", outcome: "balance_paid" }
    : duplicate;
}

async function handleCheckout(
  event: CheckoutEvent,
  context: StripeEventContext,
): Promise<StripeEventResult> {
  const { repositories, now } = context;
  if (!event.paid || event.bookingId === undefined) return ignored;
  // A restoring session (F-21) is never a deposit or a balance.
  if (event.paymentKind === "restoring") {
    return handleRestoring({ ...event, bookingId: event.bookingId }, context);
  }
  if (event.orderId !== undefined) {
    return handleBalance({ ...event, bookingId: event.bookingId }, context);
  }
  if (event.currency.toLowerCase() !== "usd") return ignored;
  const found = await repositories.bookings.get(event.bookingId);
  if (!found.ok) return unavailable;
  const document = found.value;
  if (document === null) return ignored;

  const action = classifyDepositPayment(document, {
    amountCents: event.amountCents,
  });
  if (action.kind === "ignore") {
    const listed = await repositories.payments.listByBooking(document.id);
    if (!listed.ok) return unavailable;
    const own = listed.value.find((p) =>
      p.stripeEventIds.includes(event.eventId),
    );
    if (own === undefined) return ignored;
    // A first delivery that confirmed the booking and stopped before the slot
    // was booked: finish it. A booked slot means the whole first run finished.
    if (
      document.depositPaymentId === own.id &&
      (await finishSlot(document, context))
    ) {
      return { status: "processed", outcome: "confirmed" };
    }
    return duplicate;
  }

  const at = now.toISOString();
  const payment: PaymentDocument = {
    id: context.newId(),
    type: "payment",
    bookingId: document.id,
    kind: "deposit",
    stripeCheckoutSessionId: event.sessionId,
    ...(event.paymentIntentId !== undefined && {
      stripePaymentIntentId: event.paymentIntentId,
    }),
    stripeEventIds: [event.eventId],
    amountCents: event.amountCents,
    // A payment that does not match the terms is not counted as the deposit.
    status: action.kind === "amount_mismatch" ? "pending" : "succeeded",
    at,
    createdAt: at,
    updatedAt: at,
  };
  const stored = await repositories.payments.putIfAbsent(
    payment,
    event.eventId,
  );
  if (!stored.ok) return unavailable;
  // On a repeat the first delivery may have stopped half way: finish what is left.
  const recorded = stored.value.payment;
  if (!stored.value.applied && action.kind === "amount_mismatch") {
    return duplicate;
  }
  if (action.kind === "confirm") return confirm(document, recorded, context);
  if (action.kind === "refund") return refund(recorded, context);
  return { status: "processed", outcome: "amount_mismatch" };
}

/**
 * Reads one Stripe delivery. The route answers 200 for `processed`,
 * `duplicate` and `ignored`, 400 for `invalid_signature` and 503 for
 * `not_configured` and `unavailable` (Stripe then retries). Never throws.
 */
export async function handleStripeEvent(
  rawBody: string,
  signature: string | null | undefined,
  context: StripeEventContext,
): Promise<StripeEventResult> {
  try {
    const verified = context.gateway.verifyWebhook(rawBody, signature);
    if (!verified.ok) {
      return {
        status:
          verified.error === "not_configured"
            ? "not_configured"
            : "invalid_signature",
      };
    }
    const { event } = verified;
    if (event.kind === "checkout_completed") {
      return await handleCheckout(event, context);
    }
    if (event.kind === "refund_updated") {
      return await handleRefundEvent(event, context);
    }
    return ignored;
  } catch {
    return unavailable;
  }
}
