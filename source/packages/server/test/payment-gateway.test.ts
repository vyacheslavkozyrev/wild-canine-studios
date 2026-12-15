import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import Stripe from "stripe";
import { describe, expect, it } from "vitest";
import {
  classifyStripeError,
  createFakePaymentGateway,
  createStripeGateway,
  createUnconfiguredGateway,
  mapStripeEvent,
  paymentGatewayFromEnv,
} from "../src";
import type { StripeClientLike } from "../src";

const SECRET = "whsec_test_secret";
const stripe = new Stripe("sk_test_unused");

function signed(payload: object, secret = SECRET, timestamp?: number) {
  const body = JSON.stringify(payload);
  const signature = stripe.webhooks.generateTestHeaderString({
    payload: body,
    secret,
    ...(timestamp === undefined ? {} : { timestamp }),
  });
  return { body, signature };
}

const completed = {
  id: "evt_1",
  object: "event",
  type: "checkout.session.completed",
  data: {
    object: {
      id: "cs_test_1",
      object: "checkout.session",
      amount_total: 2000,
      currency: "usd",
      payment_status: "paid",
      payment_intent: "pi_1",
      metadata: { bookingId: "b-1" },
    },
  },
};

const refundEvent = (type: string, status: string) => ({
  id: "evt_2",
  object: "event",
  type,
  data: {
    object: {
      id: "re_1",
      object: "refund",
      amount: 2000,
      status,
      payment_intent: "pi_1",
    },
  },
});

interface Calls {
  expired: string[];
  options: ({ idempotencyKey: string } | undefined)[];
  sessions: Stripe.Checkout.SessionCreateParams[];
  refunds: {
    params: Stripe.RefundCreateParams;
    options: { idempotencyKey: string };
  }[];
}

function harness(failure?: unknown, url: string | null = "https://c.test/x") {
  const calls: Calls = { sessions: [], refunds: [], expired: [], options: [] };
  const client: StripeClientLike = {
    checkout: {
      sessions: {
        create: async (params, options) => {
          if (failure) throw failure;
          calls.sessions.push(params);
          calls.options.push(options);
          return { id: "cs_test_9", url };
        },
        expire: async (id) => {
          if (failure) throw failure;
          calls.expired.push(id);
          return {};
        },
      },
    },
    refunds: {
      create: async (params, options) => {
        if (failure) throw failure;
        calls.refunds.push({ params, options });
        return { id: "re_9", status: "pending" };
      },
    },
    webhooks: stripe.webhooks,
  };
  const gateway = createStripeGateway({
    client,
    webhookSecret: SECRET,
    siteUrl: "https://site.test",
  });
  return { calls, gateway };
}

const checkoutRequest = {
  bookingId: "b-1",
  amountCents: 2000,
  customerEmail: "client@client.test",
  returnPath: "/pay/tok",
};

const balanceRequest = {
  bookingId: "b-1",
  orderId: "o-1",
  amountCents: 7500,
  customerEmail: "client@client.test",
  returnPath: "/en/gallery/tok",
  locale: "es" as const,
  expiresAt: 1_800_000_000,
};

describe("F-19 balance checkout", () => {
  it("F-19 AC-015 AC-021 creates a session for exactly the balance in USD with booking and order ids as metadata", async () => {
    const { calls, gateway } = harness();
    const result = await gateway.createBalanceCheckout(balanceRequest);
    expect(result).toEqual({
      ok: true,
      value: { sessionId: "cs_test_9", url: "https://c.test/x" },
    });
    const [params] = calls.sessions;
    expect(params?.line_items?.[0]?.price_data?.unit_amount).toBe(7500);
    expect(params?.line_items?.[0]?.price_data?.currency).toBe("usd");
    expect(params?.metadata).toEqual({ bookingId: "b-1", orderId: "o-1" });
    expect(params?.customer_email).toBe("client@client.test");
    expect(params?.locale).toBe("es");
    expect(JSON.stringify(params)).not.toMatch(/card/i);
  });

  it("F-19 AC-016 success and cancel return to the gallery page on the site origin", async () => {
    const { calls, gateway } = harness();
    await gateway.createBalanceCheckout(balanceRequest);
    expect(calls.sessions[0]?.success_url).toBe(
      "https://site.test/en/gallery/tok?payment=done",
    );
    expect(calls.sessions[0]?.cancel_url).toBe(
      "https://site.test/en/gallery/tok?payment=cancelled",
    );
  });

  it("F-19 AC-020 the session expires at the time the caller gives", async () => {
    const { calls, gateway } = harness();
    await gateway.createBalanceCheckout(balanceRequest);
    expect(calls.sessions[0]?.expires_at).toBe(1_800_000_000);
  });

  it("F-19 AC-017 the idempotency key is made from the order id", async () => {
    const { calls, gateway } = harness();
    await gateway.createBalanceCheckout(balanceRequest);
    expect(calls.options[0]).toEqual({ idempotencyKey: "balance-o-1" });
  });

  it("F-19 AC-019 a refusal, an outage and a missing URL are reduced to a kind", async () => {
    const refused = harness({ statusCode: 400, message: "secret sk_live_x" });
    expect(await refused.gateway.createBalanceCheckout(balanceRequest)).toEqual(
      { ok: false, error: "rejected" },
    );
    const down = harness(new Error("ECONNRESET"));
    expect(await down.gateway.createBalanceCheckout(balanceRequest)).toEqual({
      ok: false,
      error: "unreachable",
    });
    const noUrl = harness(undefined, null);
    expect(await noUrl.gateway.createBalanceCheckout(balanceRequest)).toEqual({
      ok: false,
      error: "rejected",
    });
  });

  it("F-19 AC-023 expires a session by id and reduces a failure to a kind", async () => {
    const { calls, gateway } = harness();
    expect(await gateway.expireCheckout("cs_1")).toEqual({
      ok: true,
      value: true,
    });
    expect(calls.expired).toEqual(["cs_1"]);
    const failing = harness({ statusCode: 400 });
    expect(await failing.gateway.expireCheckout("cs_1")).toEqual({
      ok: false,
      error: "rejected",
    });
  });

  it("F-19 AC-021 the fake keeps one session per order key, records expiries and can fail", async () => {
    const fake = createFakePaymentGateway();
    const first = await fake.createBalanceCheckout(balanceRequest);
    const again = await fake.createBalanceCheckout(balanceRequest);
    const other = await fake.createBalanceCheckout({
      ...balanceRequest,
      orderId: "o-2",
    });
    expect(again).toEqual(first);
    expect(other).not.toEqual(first);
    expect(fake.balanceCheckouts[0]?.idempotencyKey).toBe("balance-o-1");
    await fake.expireCheckout("cs_x");
    expect(fake.expired).toEqual(["cs_x"]);
    fake.failWith("unreachable");
    expect(await fake.createBalanceCheckout(balanceRequest)).toEqual({
      ok: false,
      error: "unreachable",
    });
    expect(await fake.expireCheckout("cs_y")).toEqual({
      ok: false,
      error: "unreachable",
    });
  });
});

describe("F-16 payment gateway", () => {
  it("F-16 AC-012 creates a Checkout Session for the deposit in cents and USD with the booking id and the email", async () => {
    const { calls, gateway } = harness();
    const result = await gateway.createDepositCheckout(checkoutRequest);
    expect(result).toEqual({
      ok: true,
      value: { sessionId: "cs_test_9", url: "https://c.test/x" },
    });
    const [params] = calls.sessions;
    expect(params).toMatchObject({
      mode: "payment",
      customer_email: "client@client.test",
      metadata: { bookingId: "b-1" },
      success_url: "https://site.test/pay/tok/done",
      cancel_url: "https://site.test/pay/tok/cancelled",
    });
    expect(params?.line_items?.[0]?.price_data).toMatchObject({
      currency: "usd",
      unit_amount: 2000,
    });
  });

  it("F-16 AC-012 a session with no URL is a refusal", async () => {
    const { gateway } = harness(undefined, null);
    expect(await gateway.createDepositCheckout(checkoutRequest)).toEqual({
      ok: false,
      error: "rejected",
    });
  });

  it("F-16 AC-031 refunds the deposit's amount on its payment intent", async () => {
    const { calls, gateway } = harness();
    const result = await gateway.refundDeposit({
      paymentId: "pay-1",
      paymentIntentId: "pi_1",
      amountCents: 2000,
    });
    expect(result).toEqual({
      ok: true,
      value: { refundId: "re_9", status: "pending" },
    });
    expect(calls.refunds[0]?.params).toEqual({
      payment_intent: "pi_1",
      amount: 2000,
    });
  });

  it("F-16 AC-032 the refund request carries an idempotency key made from the payment id", async () => {
    const { calls, gateway } = harness();
    const request = {
      paymentId: "pay-1",
      paymentIntentId: "pi_1",
      amountCents: 2000,
    };
    await gateway.refundDeposit(request);
    await gateway.refundDeposit(request);
    expect(calls.refunds.map((call) => call.options.idempotencyKey)).toEqual([
      "refund-pay-1",
      "refund-pay-1",
    ]);
  });

  it.each([
    [{ statusCode: 402 }, "rejected"],
    [{ statusCode: 400 }, "rejected"],
    [{ statusCode: 429 }, "unreachable"],
    [{ statusCode: 408 }, "unreachable"],
    [{ statusCode: 503 }, "unreachable"],
    [new Error("ECONNRESET with client@client.test"), "unreachable"],
    [undefined, "unreachable"],
  ])(
    "F-16 AC-032 classifies a Stripe failure %j as %s",
    async (failure, kind) => {
      expect(classifyStripeError(failure)).toBe(kind);
      const { gateway } = harness(failure ?? new Error("x"));
      const result = await gateway.refundDeposit({
        paymentId: "p",
        paymentIntentId: "pi",
        amountCents: 2000,
      });
      expect(result).toEqual({ ok: false, error: kind });
    },
  );

  it("F-16 AC-019 accepts a correctly signed payload and maps the completed checkout", () => {
    const { gateway } = harness();
    const { body, signature } = signed(completed);
    expect(gateway.verifyWebhook(body, signature)).toEqual({
      ok: true,
      event: {
        kind: "checkout_completed",
        eventId: "evt_1",
        sessionId: "cs_test_1",
        paymentIntentId: "pi_1",
        bookingId: "b-1",
        amountCents: 2000,
        currency: "usd",
        paid: true,
      },
    });
  });

  it("F-16 AC-019 rejects a missing, wrong, stale or tampered signature", () => {
    const { gateway } = harness();
    const good = signed(completed);
    const wrongSecret = signed(completed, "whsec_other");
    const stale = signed(
      completed,
      SECRET,
      Math.floor(Date.now() / 1000) - 3600,
    );
    for (const [body, signature] of [
      [good.body, undefined],
      [good.body, ""],
      [good.body, "t=1,v1=bad"],
      [wrongSecret.body, wrongSecret.signature],
      [stale.body, stale.signature],
      [`${good.body} `, good.signature],
    ] as const) {
      expect(gateway.verifyWebhook(body, signature)).toEqual({
        ok: false,
        error: "invalid",
      });
    }
  });

  it("F-16 AC-019 a gateway with no webhook secret answers not_configured", () => {
    const gateway = createStripeGateway({
      client: stripe,
      webhookSecret: undefined,
      siteUrl: "https://site.test",
    });
    const { body, signature } = signed(completed);
    expect(gateway.verifyWebhook(body, signature)).toEqual({
      ok: false,
      error: "not_configured",
    });
  });

  it.each([
    ["refund.created", "pending", "pending"],
    ["refund.updated", "succeeded", "succeeded"],
    ["refund.updated", "failed", "failed"],
    ["refund.updated", "canceled", "failed"],
  ])("F-16 AC-033 maps %s with status %s", (type, status, expected) => {
    const event = mapStripeEvent(refundEvent(type, status) as Stripe.Event);
    expect(event).toEqual({
      kind: "refund_updated",
      eventId: "evt_2",
      refundId: "re_1",
      paymentIntentId: "pi_1",
      amountCents: 2000,
      status: expected,
    });
  });

  it.each([
    [true, "succeeded"],
    [false, "pending"],
  ])(
    "F-16 AC-033 maps charge.refunded with refunded %s as %s",
    (refunded, expected) => {
      const event = mapStripeEvent({
        id: "evt_4",
        type: "charge.refunded",
        data: {
          object: {
            id: "ch_1",
            object: "charge",
            amount_refunded: 2000,
            refunded,
            payment_intent: "pi_1",
            refunds: { data: [{ id: "re_1" }] },
          },
        },
      } as Stripe.Event);
      expect(event).toEqual({
        kind: "refund_updated",
        eventId: "evt_4",
        refundId: "re_1",
        paymentIntentId: "pi_1",
        amountCents: 2000,
        status: expected,
      });
    },
  );

  it("F-16 AC-019 an event type F-16 does not use is ignored", () => {
    expect(
      mapStripeEvent({ id: "evt_3", type: "customer.created" } as Stripe.Event),
    ).toEqual({ kind: "ignored", eventId: "evt_3" });
  });

  it("F-16 AC-039 without a key every call answers not_configured and changes nothing", async () => {
    for (const gateway of [
      createUnconfiguredGateway(),
      paymentGatewayFromEnv({ SITE_URL: "https://site.test" }),
      paymentGatewayFromEnv({ STRIPE_SECRET_KEY: " ", SITE_URL: "https://s" }),
      paymentGatewayFromEnv({ STRIPE_SECRET_KEY: "sk_test_x" }),
    ]) {
      expect(gateway.configured).toBe(false);
      expect(await gateway.createDepositCheckout(checkoutRequest)).toEqual({
        ok: false,
        error: "not_configured",
      });
      expect(await gateway.createBalanceCheckout(balanceRequest)).toEqual({
        ok: false,
        error: "not_configured",
      });
      expect(await gateway.expireCheckout("cs_1")).toEqual({
        ok: false,
        error: "not_configured",
      });
      expect(
        await gateway.refundDeposit({
          paymentId: "p",
          paymentIntentId: "pi",
          amountCents: 2000,
        }),
      ).toEqual({ ok: false, error: "not_configured" });
      expect(gateway.verifyWebhook("{}", "sig")).toEqual({
        ok: false,
        error: "not_configured",
      });
    }
  });

  it("F-16 AC-037 the factory reads the key, the webhook secret and the site URL from the environment", () => {
    const gateway = paymentGatewayFromEnv({
      STRIPE_SECRET_KEY: "sk_test_x",
      STRIPE_WEBHOOK_SECRET: SECRET,
      SITE_URL: "https://site.test/",
    });
    expect(gateway.configured).toBe(true);
    const { body, signature } = signed(completed);
    expect(gateway.verifyWebhook(body, signature).ok).toBe(true);
  });

  it("F-16 AC-032 the fake refunds once per idempotency key and can fail", async () => {
    const fake = createFakePaymentGateway();
    const request = {
      paymentId: "p1",
      paymentIntentId: "pi",
      amountCents: 2000,
    };
    const first = await fake.refundDeposit(request);
    const second = await fake.refundDeposit(request);
    expect(first).toEqual(second);
    fake.failWith("unreachable");
    expect(await fake.refundDeposit(request)).toEqual({
      ok: false,
      error: "unreachable",
    });
    expect(await fake.createDepositCheckout(checkoutRequest)).toEqual({
      ok: false,
      error: "unreachable",
    });
    fake.failWith(undefined);
    const call = fake.signedWebhook({ kind: "ignored", eventId: "e" });
    expect(fake.verifyWebhook(call.rawBody, call.signature).ok).toBe(true);
    expect(fake.verifyWebhook(call.rawBody, "nope").ok).toBe(false);
  });
});

describe("F-16 AC-037 Stripe SDK boundary", () => {
  const root = resolve(import.meta.dirname, "../../..");
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        return ["node_modules", ".next", "dist"].includes(entry.name)
          ? []
          : files(path);
      }
      return /\.(ts|tsx|mjs|js)$/.test(entry.name) ? [path] : [];
    });

  it("F-16 AC-037 only the adapter's file in server imports the stripe SDK", () => {
    const importers = ["packages", "apps"]
      .flatMap((dir) => files(join(root, dir)))
      .map((path) => relative(root, path))
      .filter((path) => !path.includes("/test/"))
      .filter((path) =>
        /from\s+["']stripe["']|import\(\s*["']stripe["']/.test(
          readFileSync(join(root, path), "utf8"),
        ),
      );
    expect(importers).toEqual([
      "packages/server/src/payments/stripe-adapter.ts",
    ]);
  });
});
