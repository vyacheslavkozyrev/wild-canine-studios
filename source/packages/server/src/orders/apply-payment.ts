import {
  applyOrderPayment,
  changeBooking,
  confirmZeroBalance,
  markZipFailed,
  queueZip,
  rejectPayment,
  type BookingDocument,
  type OrderDocument,
  type PaymentDocument,
} from "@wcs/core";
import { recordBalanceShare } from "./share.js";
import {
  notConfiguredDeliveryZipQueue,
  type DeliveryZipQueue,
} from "../delivery/queue.js";
import { sendDeliveryEmail } from "../delivery/email.js";
import { sendReviewInvitation } from "../reviews/invitation.js";
import type { EmailService } from "../email/send.js";
import { bookingEntity } from "../payments/booking-entity.js";
import type { Repositories } from "../repositories/types.js";

// The one place an order becomes paid (F-19, architecture decision 46): the verified Stripe
// webhook and the zero-balance confirm both come here, so paid, delivered and what follows
// behave the same on both. Every step is safe to repeat: a retry finishes what a first run left
// half done. Nothing here logs and no result carries a value.

/** How many times a write is retried when another write came first. */
const MAX_ATTEMPTS = 4;

/** The id of the payment of an order's balance: one per order, so a retry finds it. */
export const balancePaymentId = (orderId: string): string =>
  `balance-${orderId}`;

export type BalancePayment =
  | {
      readonly kind: "stripe";
      readonly sessionId: string;
      readonly amountCents: number;
      readonly currency: string;
      readonly paymentIntentId?: string | undefined;
      readonly eventId: string;
    }
  /** A frozen balance of $0: no Stripe session, no payment document. */
  | { readonly kind: "zero" };

/** The id of the payment kept for a refused charge, so the photographer sees the money to deal with by hand. */
export const attentionPaymentId = (eventId: string): string =>
  `balance-attention-${eventId}`;

export type ApplyPaymentResult =
  /** The order is paid; `changed` is false when it already was. */
  | {
      readonly kind: "paid";
      readonly order: OrderDocument;
      readonly changed: boolean;
    }
  /** The payment does not match the order; the refusal is noted in its history. */
  | {
      readonly kind: "rejected";
      /** `invalid_amount`, `invalid_order` (not the current session) or `booking_not_open`. */
      readonly reason: string;
    }
  | { readonly kind: "unavailable" };

export interface ApplyPaymentContext {
  readonly repositories: Repositories;
  readonly now: Date;
  /** Where the zip message goes; without it the zip stays `preparing` (F-20 AC-046). */
  readonly zipQueue?: DeliveryZipQueue | undefined;
  /** Sends the delivery email; without it the email is left for the admin to send. */
  readonly email?: Pick<EmailService, "sendEmail"> | undefined;
  readonly siteUrl?: string | undefined;
  readonly linkSecret?: string | undefined;
}

/** Marks the zip `failed` (`storage_error`) with the versioned put; never touches the payment. */
export async function failZip(
  bookingId: string,
  context: Pick<ApplyPaymentContext, "repositories" | "now">,
): Promise<void> {
  const { repositories, now } = context;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const found = await repositories.orders.getByBooking(bookingId);
    if (!found.ok || found.value === null) return;
    const current = found.value;
    const marked = markZipFailed(current, {
      reason: "storage_error",
      at: now.toISOString(),
    });
    if (!marked.ok || !marked.value.changed) return;
    const written = await repositories.orders.put(
      { ...marked.value.order, version: current.version + 1 },
      current.version,
    );
    if (written.ok || written.error.code !== "conflict") return;
  }
}

/**
 * F-20: the zip becomes `preparing` and its message is sent (once, when the state changed), then
 * the delivery email goes out (once per order), then the review invitation (once per booking).
 * No step can fail the payment: a failure leaves the zip `preparing` (not configured) or `failed`
 * (a send failure), or the email marked failed, and the admin page shows both.
 */
async function startDelivery(
  order: OrderDocument,
  context: ApplyPaymentContext,
): Promise<void> {
  const { repositories, now } = context;
  try {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const found = await repositories.orders.getByBooking(order.bookingId);
      if (!found.ok || found.value === null) break;
      const current = found.value;
      const queued = queueZip(current, { at: now.toISOString() });
      if (!queued.ok || !queued.value.changed) break;
      const written = await repositories.orders.put(
        { ...queued.value.order, version: current.version + 1 },
        current.version,
      );
      if (written.ok) {
        const sent = await (
          context.zipQueue ?? notConfiguredDeliveryZipQueue
        ).enqueue(order.bookingId);
        // A real send failure leaves nothing to build the zip: mark it failed so the admin can
        // build it again. Not configured stays preparing (AC-046).
        if (!sent.ok && sent.reason === "unavailable") {
          await failZip(order.bookingId, context);
        }
        break;
      }
      if (written.error.code !== "conflict") break;
    }
  } catch {
    // The zip stays as it was; the payment stands.
  }
  const { email } = context;
  if (email === undefined) return;
  try {
    await sendDeliveryEmail(order.bookingId, {
      repositories,
      email,
      now,
      siteUrl: context.siteUrl,
      linkSecret: context.linkSecret,
    });
  } catch {
    // Recorded by the sender where it can be; the payment stands.
  }
  // F-22: the review invitation follows the delivery email; created once, so a repeat is a no-op.
  try {
    await sendReviewInvitation(order.bookingId, {
      repositories,
      email,
      now,
      siteUrl: context.siteUrl,
    });
  } catch {
    // Recorded by the sender where it can be; the payment and the delivery stand.
  }
}

/** Moves the booking to `delivered`; a booking already past `gallery_open` is left as it is. */
async function deliverBooking(
  bookingId: string,
  context: ApplyPaymentContext,
): Promise<boolean> {
  const { repositories, now } = context;
  const found = await repositories.bookings.get(bookingId);
  if (!found.ok || found.value === null) return false;
  const document = found.value;
  if (document.status !== "gallery_open") return true;
  const changed = changeBooking({
    booking: bookingEntity(document),
    event: "balancePaid",
    actor: "payment",
    now,
  });
  if (!changed.ok) return false;
  const delivered: BookingDocument = {
    ...document,
    status: changed.value.booking.status,
    updatedAt: now.toISOString(),
  };
  const stored = await repositories.bookings.putIfStatus(
    delivered,
    document.status,
  );
  if (stored.ok) return true;
  // Another run delivered it first.
  const again = await repositories.bookings.get(bookingId);
  return again.ok && again.value?.status !== "gallery_open";
}

/**
 * What follows a paid order, safe to repeat: the booking is delivered, then the referrer's share
 * is written. False when a store failed.
 */
async function finishPaid(
  order: OrderDocument,
  context: ApplyPaymentContext,
): Promise<boolean> {
  const { repositories } = context;
  if (!(await deliverBooking(order.bookingId, context))) return false;
  const booking = await repositories.bookings.get(order.bookingId);
  if (!booking.ok || booking.value === null) return false;
  const shared = await recordBalanceShare(order, booking.value, repositories);
  await startDelivery(order, context);
  return shared;
}

/**
 * Records a refused charge: a pending payment (keyed on the event, so a replay writes none) and
 * a note in the order's history, written once. Nothing else changes (AC-024, AC-030, AC-031).
 */
async function recordRefusal(
  order: OrderDocument,
  payment: Extract<BalancePayment, { kind: "stripe" }>,
  reason: string,
  context: ApplyPaymentContext,
): Promise<ApplyPaymentResult> {
  const { repositories, now } = context;
  const at = now.toISOString();
  const document: PaymentDocument = {
    id: attentionPaymentId(payment.eventId),
    type: "payment",
    bookingId: order.bookingId,
    kind: "balance",
    stripeCheckoutSessionId: payment.sessionId,
    ...(payment.paymentIntentId !== undefined && {
      stripePaymentIntentId: payment.paymentIntentId,
    }),
    stripeEventIds: [payment.eventId],
    amountCents: payment.amountCents,
    status: "pending",
    at,
    createdAt: at,
    updatedAt: at,
  };
  const recorded = await repositories.payments.putIfAbsent(
    document,
    payment.eventId,
  );
  if (!recorded.ok) return { kind: "unavailable" };
  if (recorded.value.applied) {
    const noted = rejectPayment(order, { reason, at });
    const written = await repositories.orders.put(
      { ...noted, version: order.version + 1 },
      order.version,
    );
    if (!written.ok && written.error.code !== "conflict") {
      return { kind: "unavailable" };
    }
  }
  return { kind: "rejected", reason };
}

/** True when this charge was already recorded for the order (a replayed event or session). */
async function alreadyRecorded(
  bookingId: string,
  payment: Extract<BalancePayment, { kind: "stripe" }>,
  repositories: Repositories,
): Promise<boolean | undefined> {
  const listed = await repositories.payments.listByBooking(bookingId);
  if (!listed.ok) return undefined;
  return listed.value.some(
    (p) =>
      p.kind === "balance" &&
      p.status === "succeeded" &&
      (p.stripeCheckoutSessionId === payment.sessionId ||
        p.stripeEventIds.includes(payment.eventId)),
  );
}

/**
 * Applies a payment of the balance to the order of `bookingId`: marks the order paid, records
 * the payment of a Stripe charge and moves the booking to `delivered` with actor `payment`.
 * The chosen photos are delivered with the paid order (their flag lives in the order).
 */
export async function applyBalancePayment(
  bookingId: string,
  payment: BalancePayment,
  context: ApplyPaymentContext,
): Promise<ApplyPaymentResult> {
  const { repositories, now } = context;
  const at = now.toISOString();
  try {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const stored = await repositories.orders.getByBooking(bookingId);
      if (!stored.ok || stored.value === null) return { kind: "unavailable" };
      const order = stored.value;
      const paymentId = balancePaymentId(order.id);
      if (payment.kind === "stripe") {
        if (order.status === "paid") {
          const known = await alreadyRecorded(bookingId, payment, repositories);
          if (known === undefined) return { kind: "unavailable" };
          if (known) {
            if (!(await finishPaid(order, context))) {
              return { kind: "unavailable" };
            }
            return { kind: "paid", order, changed: false };
          }
          return recordRefusal(order, payment, "invalid_order", context);
        }
        const booking = await repositories.bookings.get(bookingId);
        if (!booking.ok) return { kind: "unavailable" };
        if (booking.value?.status !== "gallery_open") {
          return recordRefusal(order, payment, "booking_not_open", context);
        }
      }
      const applied =
        payment.kind === "zero"
          ? confirmZeroBalance(order, { paymentId, paidAt: at })
          : applyOrderPayment(order, {
              sessionId: payment.sessionId,
              amountCents: payment.amountCents,
              currency: payment.currency,
              paymentId,
              paidAt: at,
            });
      if (!applied.ok) {
        if (payment.kind === "stripe") {
          return recordRefusal(order, payment, applied.error.code, context);
        }
        const noted = rejectPayment(order, { reason: applied.error.code, at });
        await repositories.orders.put(
          { ...noted, version: order.version + 1 },
          order.version,
        );
        return { kind: "rejected", reason: applied.error.code };
      }
      const { changed } = applied.value;
      let paid = applied.value.order;

      if (payment.kind === "stripe" && changed) {
        const document: PaymentDocument = {
          id: paymentId,
          type: "payment",
          bookingId,
          kind: "balance",
          stripeCheckoutSessionId: payment.sessionId,
          ...(payment.paymentIntentId !== undefined && {
            stripePaymentIntentId: payment.paymentIntentId,
          }),
          stripeEventIds: [payment.eventId],
          amountCents: payment.amountCents,
          status: "succeeded",
          at,
          createdAt: at,
          updatedAt: at,
        };
        const recorded = await repositories.payments.putIfAbsent(
          document,
          payment.eventId,
        );
        if (!recorded.ok) return { kind: "unavailable" };
      }

      if (changed) {
        const written = await repositories.orders.put(
          { ...paid, version: order.version + 1 },
          order.version,
        );
        if (!written.ok) {
          if (written.error.code === "conflict") continue;
          return { kind: "unavailable" };
        }
        paid = written.value;
      }
      if (!(await finishPaid(paid, context))) return { kind: "unavailable" };
      return { kind: "paid", order: paid, changed };
    }
    return { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}
