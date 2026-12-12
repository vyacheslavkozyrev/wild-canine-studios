import type { PaymentDocument } from "@wcs/core";
import type { GatewayEvent } from "./gateway.js";
import type { StripeEventContext, StripeEventResult } from "./webhook.js";

// The Stripe webhook of F-16, refund part (AC-033): a refund event finishes the
// pending refund payment as succeeded or failed, once. The payment is found by
// the refund id, or by the payment intent when the event names no refund. A
// repeated event (the event id is a unique key) and a payment already finished
// change nothing. Nothing here logs.

type RefundEvent = Extract<GatewayEvent, { kind: "refund_updated" }>;

const ignored = { status: "ignored" } as const;
const duplicate = { status: "duplicate" } as const;
const unavailable = { status: "unavailable" } as const;

const ownedBy = (event: RefundEvent) => (payment: PaymentDocument) =>
  payment.kind === "refund" &&
  (event.refundId === undefined ||
    payment.stripeRefundId === undefined ||
    payment.stripeRefundId === event.refundId);

export async function handleRefundEvent(
  event: RefundEvent,
  context: StripeEventContext,
): Promise<StripeEventResult> {
  const { repositories, now } = context;
  if (event.paymentIntentId === undefined) return ignored;
  const listed = await repositories.payments.listByPaymentIntent(
    event.paymentIntentId,
  );
  if (!listed.ok) return unavailable;
  const refunds = listed.value.filter(ownedBy(event));
  const seen = refunds.find((p) => p.stripeEventIds.includes(event.eventId));
  if (seen !== undefined) return duplicate;
  const pending = refunds.find((p) => p.status === "pending");
  if (pending === undefined) return refunds.length > 0 ? duplicate : ignored;
  // A refund still in progress finishes with a later event.
  if (event.status === "pending") return ignored;

  const stored = await repositories.payments.putIfAbsent(
    {
      ...pending,
      ...(event.refundId !== undefined && { stripeRefundId: event.refundId }),
      status: event.status,
      stripeEventIds: [...pending.stripeEventIds, event.eventId],
      updatedAt: now.toISOString(),
    },
    event.eventId,
  );
  if (!stored.ok) return unavailable;
  if (!stored.value.applied) return duplicate;
  return {
    status: "processed",
    outcome:
      event.status === "succeeded" ? "refund_succeeded" : "refund_failed",
  };
}
