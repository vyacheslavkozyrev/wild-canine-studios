// The Stripe port of F-16 (architecture decision 43): the only way the rest of
// the server talks to the payment provider. An implementation never throws for
// a provider problem and never logs a key, a secret, a body or an address.

/** `not_configured`: no key; `rejected`: Stripe refused; `unreachable`: network or server trouble, worth a retry. */
export type GatewayError = "not_configured" | "rejected" | "unreachable";

export type GatewayResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: GatewayError };

export interface DepositCheckoutRequest {
  readonly bookingId: string;
  /** Integer cents, computed by `core` from the booking's terms. */
  readonly amountCents: number;
  readonly customerEmail: string;
  /** The site path of the pay page, for example `/pay/<token>`; the return pages are `<path>/done` and `<path>/cancelled`. */
  readonly returnPath: string;
}

export interface DepositCheckout {
  readonly sessionId: string;
  readonly url: string;
}

export interface BalanceCheckoutRequest {
  readonly bookingId: string;
  /** The frozen order; metadata, and the idempotency key is made from it, so a retry never opens two sessions. */
  readonly orderId: string;
  /** Integer cents, computed by `core` (the balance); the caller never starts a session below the Stripe minimum. */
  readonly amountCents: number;
  readonly customerEmail: string;
  /** The site path of the gallery page, for example `/en/gallery/<token>`; Stripe returns there on success and on cancel. */
  readonly returnPath: string;
  /** The booking's language, for the Checkout page (D9). */
  readonly locale: "en" | "es";
  /** Unix seconds, from the caller's clock: between 30 minutes and 24 hours ahead (Stripe's limits). */
  readonly expiresAt: number;
}

export interface RestoringCheckoutRequest {
  readonly bookingId: string;
  /** One attempt of the booking; metadata, and the idempotency key is made from it, so a retry never opens two sessions. */
  readonly attemptId: string;
  /** Integer cents: the restoring fee of the studio setting, read on the server (`core` `restoringFee`), never from a request. */
  readonly amountCents: number;
  readonly customerEmail: string;
  /** The site path of the gallery link, for example `/en/gallery/<token>`; Stripe returns there on success and on cancel. */
  readonly returnPath: string;
  /** The booking's language, for the Checkout page. */
  readonly locale: "en" | "es";
  /** Unix seconds, from the caller's clock: between 30 minutes and 24 hours ahead (Stripe's limits). */
  readonly expiresAt: number;
}

export interface DepositRefundRequest {
  /** The refund payment's id; the idempotency key is made from it, so a retry never refunds twice. */
  readonly paymentId: string;
  readonly paymentIntentId: string;
  readonly amountCents: number;
}

export interface DepositRefund {
  readonly refundId: string;
  readonly status: "pending" | "succeeded" | "failed";
}

/** A verified Stripe event, reduced to what F-16 uses. */
export type GatewayEvent =
  | {
      readonly kind: "checkout_completed";
      readonly eventId: string;
      readonly sessionId: string;
      readonly paymentIntentId?: string;
      readonly bookingId?: string;
      /** Set on a session opened for a balance (F-19); a deposit session has none. */
      readonly orderId?: string;
      /** The `kind` metadata of the session (F-21: `restoring`); a deposit or balance session has none. */
      readonly paymentKind?: string;
      readonly amountCents: number;
      readonly currency: string;
      readonly paid: boolean;
    }
  | {
      readonly kind: "refund_updated";
      readonly eventId: string;
      /** Absent on a `charge.refunded` event that lists no refund. */
      readonly refundId?: string;
      readonly paymentIntentId?: string;
      readonly amountCents: number;
      readonly status: "pending" | "succeeded" | "failed";
    }
  | { readonly kind: "ignored"; readonly eventId: string };

/** `not_configured`: no webhook secret (the route answers 503); `invalid`: a missing, wrong or stale signature or a malformed body (400). */
export type WebhookVerification =
  | { readonly ok: true; readonly event: GatewayEvent }
  | { readonly ok: false; readonly error: "not_configured" | "invalid" };

export interface PaymentGateway {
  /** True when the secret key is set; the pay page and the approve action say payments are not set up otherwise. */
  readonly configured: boolean;
  createDepositCheckout(
    request: DepositCheckoutRequest,
  ): Promise<GatewayResult<DepositCheckout>>;
  createBalanceCheckout(
    request: BalanceCheckoutRequest,
  ): Promise<GatewayResult<DepositCheckout>>;
  /** F-21: a Checkout session for the restoring fee; metadata `kind` is `restoring`. */
  createRestoringCheckout(
    request: RestoringCheckoutRequest,
  ): Promise<GatewayResult<DepositCheckout>>;
  /** Expires an open Checkout Session so it can no longer be paid. */
  expireCheckout(sessionId: string): Promise<GatewayResult<true>>;
  refundDeposit(
    request: DepositRefundRequest,
  ): Promise<GatewayResult<DepositRefund>>;
  verifyWebhook(
    rawBody: string,
    signature: string | null | undefined,
  ): WebhookVerification;
}

export const refundIdempotencyKey = (paymentId: string): string =>
  `refund-${paymentId}`;

export const balanceIdempotencyKey = (orderId: string): string =>
  `balance-${orderId}`;

export const restoringIdempotencyKey = (attemptId: string): string =>
  `restoring-${attemptId}`;

/** A gateway for no key: every call answers `not_configured`. */
export function createUnconfiguredGateway(): PaymentGateway {
  return {
    configured: false,
    createDepositCheckout: async () => ({
      ok: false,
      error: "not_configured",
    }),
    createBalanceCheckout: async () => ({
      ok: false,
      error: "not_configured",
    }),
    createRestoringCheckout: async () => ({
      ok: false,
      error: "not_configured",
    }),
    expireCheckout: async () => ({ ok: false, error: "not_configured" }),
    refundDeposit: async () => ({ ok: false, error: "not_configured" }),
    verifyWebhook: () => ({ ok: false, error: "not_configured" }),
  };
}

export interface FakePaymentGateway extends PaymentGateway {
  readonly checkouts: DepositCheckoutRequest[];
  /** Every balance checkout request, with its idempotency key. */
  readonly balanceCheckouts: {
    readonly request: BalanceCheckoutRequest;
    readonly idempotencyKey: string;
  }[];
  /** Every restoring checkout request, with its idempotency key. */
  readonly restoringCheckouts: {
    readonly request: RestoringCheckoutRequest;
    readonly idempotencyKey: string;
  }[];
  /** The ids of the sessions expired, in order. */
  readonly expired: string[];
  /** Every refund request, with its idempotency key. */
  readonly refunds: {
    readonly request: DepositRefundRequest;
    readonly idempotencyKey: string;
  }[];
  /** Makes the next calls fail with this error; `undefined` makes them succeed again. */
  failWith(error: GatewayError | undefined): void;
  /** The status the next new refunds come back with (default `pending`). */
  answerRefundsWith(status: "pending" | "succeeded" | "failed"): void;
  /** A body and a signature the fake accepts for this event. */
  signedWebhook(event: GatewayEvent): {
    rawBody: string;
    signature: string;
  };
}

const FAKE_SIGNATURE = "fake-valid-signature";

/** An in-memory gateway for tests and local runs without Stripe. A repeated refund with one idempotency key answers the first refund. */
export function createFakePaymentGateway(): FakePaymentGateway {
  const checkouts: DepositCheckoutRequest[] = [];
  const refunds: FakePaymentGateway["refunds"][number][] = [];
  const balanceCheckouts: FakePaymentGateway["balanceCheckouts"][number][] = [];
  const restoringCheckouts: FakePaymentGateway["restoringCheckouts"][number][] =
    [];
  const restoringSessions = new Map<string, DepositCheckout>();
  const balanceSessions = new Map<string, DepositCheckout>();
  const expired: string[] = [];
  const answers = new Map<
    string,
    { refundId: string; status: "pending" | "succeeded" | "failed" }
  >();
  let refundStatus: "pending" | "succeeded" | "failed" = "pending";
  let failure: GatewayError | undefined;
  return {
    configured: true,
    checkouts,
    balanceCheckouts,
    restoringCheckouts,
    expired,
    refunds,
    failWith(error) {
      failure = error;
    },
    answerRefundsWith(status) {
      refundStatus = status;
    },
    async createDepositCheckout(request) {
      if (failure) return { ok: false, error: failure };
      checkouts.push(request);
      const sessionId = `cs_fake_${checkouts.length}`;
      return {
        ok: true,
        value: { sessionId, url: `https://checkout.fake.test/${sessionId}` },
      };
    },
    async createBalanceCheckout(request) {
      if (failure) return { ok: false, error: failure };
      const idempotencyKey = balanceIdempotencyKey(request.orderId);
      balanceCheckouts.push({ request, idempotencyKey });
      // Like Stripe, one idempotency key answers the first session.
      const session = balanceSessions.get(idempotencyKey) ?? {
        sessionId: `cs_fake_balance_${balanceSessions.size + 1}`,
        url: `https://checkout.fake.test/cs_fake_balance_${balanceSessions.size + 1}`,
      };
      balanceSessions.set(idempotencyKey, session);
      return { ok: true, value: session };
    },
    async createRestoringCheckout(request) {
      if (failure) return { ok: false, error: failure };
      const idempotencyKey = restoringIdempotencyKey(request.attemptId);
      restoringCheckouts.push({ request, idempotencyKey });
      const next = restoringSessions.size + 1;
      const session = restoringSessions.get(idempotencyKey) ?? {
        sessionId: `cs_fake_restoring_${next}`,
        url: `https://checkout.fake.test/cs_fake_restoring_${next}`,
      };
      restoringSessions.set(idempotencyKey, session);
      return { ok: true, value: session };
    },
    async expireCheckout(sessionId) {
      if (failure) return { ok: false, error: failure };
      expired.push(sessionId);
      return { ok: true, value: true };
    },
    async refundDeposit(request) {
      if (failure) return { ok: false, error: failure };
      const idempotencyKey = refundIdempotencyKey(request.paymentId);
      refunds.push({ request, idempotencyKey });
      // Like Stripe, the first answer for a key is kept, a failed one too.
      const answer = answers.get(idempotencyKey) ?? {
        refundId: `re_fake_${answers.size + 1}`,
        status: refundStatus,
      };
      answers.set(idempotencyKey, answer);
      return { ok: true, value: answer };
    },
    verifyWebhook(rawBody, signature) {
      if (signature !== FAKE_SIGNATURE) return { ok: false, error: "invalid" };
      try {
        return { ok: true, event: JSON.parse(rawBody) as GatewayEvent };
      } catch {
        return { ok: false, error: "invalid" };
      }
    },
    signedWebhook: (event) => ({
      rawBody: JSON.stringify(event),
      signature: FAKE_SIGNATURE,
    }),
  };
}
