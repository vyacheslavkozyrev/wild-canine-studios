import Stripe from "stripe";
import type {
  GatewayError,
  GatewayEvent,
  GatewayResult,
  PaymentGateway,
  WebhookVerification,
} from "./gateway.js";
import {
  balanceIdempotencyKey,
  createUnconfiguredGateway,
  refundIdempotencyKey,
  restoringIdempotencyKey,
} from "./gateway.js";

// The `stripe` SDK adapter (F-16, decision 43): the only file that imports the
// SDK (lint and F-16 AC-037). Errors are reduced to a kind; the SDK's message,
// which can hold an address or a key fragment, is never kept or logged.

/** The part of the SDK the adapter uses; tests pass a fake client and a real `Stripe` for signatures. */
export interface StripeClientLike {
  checkout: {
    sessions: {
      create(
        params: Stripe.Checkout.SessionCreateParams,
        options?: { idempotencyKey: string },
      ): Promise<{ id: string; url: string | null }>;
      expire(id: string): Promise<unknown>;
    };
  };
  refunds: {
    create(
      params: Stripe.RefundCreateParams,
      options: { idempotencyKey: string },
    ): Promise<{ id: string; status: string | null }>;
  };
  webhooks: {
    constructEvent(
      payload: string,
      header: string,
      secret: string,
    ): Stripe.Event;
  };
}

export interface StripeAdapterConfig {
  readonly client: StripeClientLike;
  readonly webhookSecret: string | undefined;
  /** The public base URL of the site, without a trailing slash. */
  readonly siteUrl: string;
}

/** A Stripe 4xx other than 408 and 429 is a refusal; no status, a timeout, 429 or 5xx is worth a retry. */
export function classifyStripeError(error: unknown): GatewayError {
  const status =
    typeof error === "object" && error !== null
      ? (error as { statusCode?: unknown }).statusCode
      : undefined;
  if (typeof status !== "number") return "unreachable";
  if (status === 408 || status === 429 || status >= 500) return "unreachable";
  return "rejected";
}

const refundStatus = (status: string | null | undefined) =>
  status === "succeeded"
    ? "succeeded"
    : status === "failed" || status === "canceled"
      ? "failed"
      : "pending";

const idOf = (value: string | { id: string } | null | undefined) =>
  typeof value === "string" ? value : value?.id;

/** Reduces a verified Stripe event to the shape F-16 uses. Exported for the sample-payload tests. */
export function mapStripeEvent(event: Stripe.Event): GatewayEvent {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      const paymentIntentId = idOf(session.payment_intent);
      const bookingId = session.metadata?.bookingId;
      const orderId = session.metadata?.orderId;
      const paymentKind = session.metadata?.kind;
      return {
        kind: "checkout_completed",
        eventId: event.id,
        sessionId: session.id,
        ...(paymentIntentId ? { paymentIntentId } : {}),
        ...(bookingId ? { bookingId } : {}),
        ...(orderId ? { orderId } : {}),
        ...(paymentKind ? { paymentKind } : {}),
        amountCents: session.amount_total ?? 0,
        currency: session.currency ?? "",
        paid: session.payment_status === "paid",
      };
    }
    case "refund.created":
    case "refund.updated": {
      const refund = event.data.object;
      const paymentIntentId = idOf(refund.payment_intent);
      return {
        kind: "refund_updated",
        eventId: event.id,
        refundId: refund.id,
        ...(paymentIntentId ? { paymentIntentId } : {}),
        amountCents: refund.amount,
        status: refundStatus(refund.status),
      };
    }
    case "charge.refunded": {
      // The charge says only that money went back: fully refunded is a
      // success; a partial refund is not the deposit refund and stays pending.
      const charge = event.data.object;
      const paymentIntentId = idOf(charge.payment_intent);
      const refundId = charge.refunds?.data[0]?.id;
      return {
        kind: "refund_updated",
        eventId: event.id,
        ...(refundId ? { refundId } : {}),
        ...(paymentIntentId ? { paymentIntentId } : {}),
        amountCents: charge.amount_refunded,
        status: charge.refunded ? "succeeded" : "pending",
      };
    }
    default:
      return { kind: "ignored", eventId: event.id };
  }
}

export function createStripeGateway(
  config: StripeAdapterConfig,
): PaymentGateway {
  const { client, webhookSecret, siteUrl } = config;
  const attempt = async <T>(
    call: () => Promise<T>,
  ): Promise<GatewayResult<T>> => {
    try {
      return { ok: true, value: await call() };
    } catch (error) {
      return { ok: false, error: classifyStripeError(error) };
    }
  };
  return {
    configured: true,
    async createDepositCheckout(request) {
      const result = await attempt(() =>
        client.checkout.sessions.create({
          mode: "payment",
          customer_email: request.customerEmail,
          client_reference_id: request.bookingId,
          metadata: { bookingId: request.bookingId },
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: "usd",
                unit_amount: request.amountCents,
                product_data: { name: "Session deposit" },
              },
            },
          ],
          success_url: `${siteUrl}${request.returnPath}/done`,
          cancel_url: `${siteUrl}${request.returnPath}/cancelled`,
        }),
      );
      if (!result.ok) return result;
      if (!result.value.url) return { ok: false, error: "rejected" };
      return {
        ok: true,
        value: { sessionId: result.value.id, url: result.value.url },
      };
    },
    async createBalanceCheckout(request) {
      const result = await attempt(() =>
        client.checkout.sessions.create(
          {
            mode: "payment",
            customer_email: request.customerEmail,
            client_reference_id: request.bookingId,
            locale: request.locale,
            metadata: {
              bookingId: request.bookingId,
              orderId: request.orderId,
            },
            line_items: [
              {
                quantity: 1,
                price_data: {
                  currency: "usd",
                  unit_amount: request.amountCents,
                  product_data: { name: "Photo session balance" },
                },
              },
            ],
            expires_at: request.expiresAt,
            success_url: `${siteUrl}${request.returnPath}?payment=done`,
            cancel_url: `${siteUrl}${request.returnPath}?payment=cancelled`,
          },
          { idempotencyKey: balanceIdempotencyKey(request.orderId) },
        ),
      );
      if (!result.ok) return result;
      if (!result.value.url) return { ok: false, error: "rejected" };
      return {
        ok: true,
        value: { sessionId: result.value.id, url: result.value.url },
      };
    },
    async createRestoringCheckout(request) {
      const result = await attempt(() =>
        client.checkout.sessions.create(
          {
            mode: "payment",
            customer_email: request.customerEmail,
            client_reference_id: request.bookingId,
            locale: request.locale,
            metadata: { bookingId: request.bookingId, kind: "restoring" },
            line_items: [
              {
                quantity: 1,
                price_data: {
                  currency: "usd",
                  unit_amount: request.amountCents,
                  product_data: { name: "Gallery restoring" },
                },
              },
            ],
            expires_at: request.expiresAt,
            success_url: `${siteUrl}${request.returnPath}?restoring=done`,
            cancel_url: `${siteUrl}${request.returnPath}?restoring=cancelled`,
          },
          { idempotencyKey: restoringIdempotencyKey(request.attemptId) },
        ),
      );
      if (!result.ok) return result;
      if (!result.value.url) return { ok: false, error: "rejected" };
      return {
        ok: true,
        value: { sessionId: result.value.id, url: result.value.url },
      };
    },
    async expireCheckout(sessionId) {
      const result = await attempt(() =>
        client.checkout.sessions.expire(sessionId),
      );
      return result.ok ? { ok: true, value: true } : result;
    },
    async refundDeposit(request) {
      const result = await attempt(() =>
        client.refunds.create(
          {
            payment_intent: request.paymentIntentId,
            amount: request.amountCents,
          },
          { idempotencyKey: refundIdempotencyKey(request.paymentId) },
        ),
      );
      if (!result.ok) return result;
      return {
        ok: true,
        value: {
          refundId: result.value.id,
          status: refundStatus(result.value.status),
        },
      };
    },
    verifyWebhook(rawBody, signature): WebhookVerification {
      if (!webhookSecret) return { ok: false, error: "not_configured" };
      if (!signature) return { ok: false, error: "invalid" };
      try {
        const event = client.webhooks.constructEvent(
          rawBody,
          signature,
          webhookSecret,
        );
        return { ok: true, event: mapStripeEvent(event) };
      } catch {
        return { ok: false, error: "invalid" };
      }
    },
  };
}

export interface PaymentEnvironment {
  readonly STRIPE_SECRET_KEY?: string | undefined;
  readonly STRIPE_WEBHOOK_SECRET?: string | undefined;
  readonly SITE_URL?: string | undefined;
}

/** The gateway for the environment: without `STRIPE_SECRET_KEY` (or `SITE_URL`) every call answers `not_configured`. */
export function paymentGatewayFromEnv(
  env: PaymentEnvironment = process.env,
): PaymentGateway {
  const key = env.STRIPE_SECRET_KEY?.trim();
  const siteUrl = env.SITE_URL?.trim().replace(/\/+$/, "");
  if (!key || !siteUrl) return createUnconfiguredGateway();
  return createStripeGateway({
    client: new Stripe(key, { timeout: 15_000, maxNetworkRetries: 1 }),
    webhookSecret: env.STRIPE_WEBHOOK_SECRET?.trim() || undefined,
    siteUrl,
  });
}
