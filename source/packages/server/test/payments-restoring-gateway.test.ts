import Stripe from "stripe";
import { describe, expect, it } from "vitest";
import {
  createFakePaymentGateway,
  createStripeGateway,
  createUnconfiguredGateway,
  mapStripeEvent,
} from "../src";
import type { StripeClientLike } from "../src";

const SECRET = "whsec_test_secret";
const stripe = new Stripe("sk_test_unused");

function harness(failure?: unknown, url: string | null = "https://c.test/x") {
  const sessions: Stripe.Checkout.SessionCreateParams[] = [];
  const options: ({ idempotencyKey: string } | undefined)[] = [];
  const client: StripeClientLike = {
    checkout: {
      sessions: {
        create: async (params, opts) => {
          if (failure) throw failure;
          sessions.push(params);
          options.push(opts);
          return { id: "cs_test_r", url };
        },
        expire: async () => ({}),
      },
    },
    refunds: { create: async () => ({ id: "re_1", status: "pending" }) },
    webhooks: stripe.webhooks,
  };
  const gateway = createStripeGateway({
    client,
    webhookSecret: SECRET,
    siteUrl: "https://site.test",
  });
  return { sessions, options, gateway };
}

const request = {
  bookingId: "b-1",
  attemptId: "a-1",
  amountCents: 2000,
  customerEmail: "client@client.test",
  returnPath: "/es/gallery/tok",
  locale: "es" as const,
  expiresAt: 1_800_000_000,
};

describe("F-21 restoring checkout", () => {
  it("F-21 AC-014 AC-019 opens a session for exactly the given cents in USD with kind restoring and the booking id", async () => {
    const { sessions, gateway } = harness();
    const result = await gateway.createRestoringCheckout(request);
    expect(result).toEqual({
      ok: true,
      value: { sessionId: "cs_test_r", url: "https://c.test/x" },
    });
    const [params] = sessions;
    expect(params?.line_items?.[0]?.price_data?.unit_amount).toBe(2000);
    expect(params?.line_items?.[0]?.price_data?.currency).toBe("usd");
    expect(params?.metadata).toEqual({ bookingId: "b-1", kind: "restoring" });
    expect(params?.locale).toBe("es");
    expect(params?.expires_at).toBe(1_800_000_000);
  });

  it("F-21 AC-014 the return addresses are on the site origin and the key comes from the attempt", async () => {
    const { sessions, options, gateway } = harness();
    await gateway.createRestoringCheckout(request);
    expect(sessions[0]?.success_url).toBe(
      "https://site.test/es/gallery/tok?restoring=done",
    );
    expect(sessions[0]?.cancel_url).toBe(
      "https://site.test/es/gallery/tok?restoring=cancelled",
    );
    expect(options[0]).toEqual({ idempotencyKey: "restoring-a-1" });
  });

  it("F-21 AC-014 a refusal, an outage and a missing URL are reduced to a kind", async () => {
    expect(
      await harness({ statusCode: 400 }).gateway.createRestoringCheckout(
        request,
      ),
    ).toEqual({ ok: false, error: "rejected" });
    expect(
      await harness(new Error("x")).gateway.createRestoringCheckout(request),
    ).toEqual({ ok: false, error: "unreachable" });
    expect(
      await harness(undefined, null).gateway.createRestoringCheckout(request),
    ).toEqual({ ok: false, error: "rejected" });
  });

  it("F-21 AC-014 without a key the gateway answers not_configured", async () => {
    expect(
      await createUnconfiguredGateway().createRestoringCheckout(request),
    ).toEqual({ ok: false, error: "not_configured" });
  });

  it("F-21 AC-023 the webhook event carries the session kind, none for other sessions", () => {
    const event = (metadata: Record<string, string>) =>
      ({
        id: "evt_1",
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_1",
            amount_total: 2000,
            currency: "usd",
            payment_status: "paid",
            metadata,
          },
        },
      }) as unknown as Stripe.Event;
    expect(
      mapStripeEvent(event({ bookingId: "b-1", kind: "restoring" })),
    ).toMatchObject({ kind: "checkout_completed", paymentKind: "restoring" });
    expect("paymentKind" in mapStripeEvent(event({ bookingId: "b-1" }))).toBe(
      false,
    );
  });

  it("F-21 AC-014 the fake keeps one session per attempt, records requests and can fail", async () => {
    const fake = createFakePaymentGateway();
    const first = await fake.createRestoringCheckout(request);
    const again = await fake.createRestoringCheckout(request);
    const other = await fake.createRestoringCheckout({
      ...request,
      attemptId: "a-2",
    });
    expect(again).toEqual(first);
    expect(other).not.toEqual(first);
    expect(fake.restoringCheckouts).toHaveLength(3);
    expect(fake.restoringCheckouts[0]?.idempotencyKey).toBe("restoring-a-1");
    fake.failWith("unreachable");
    expect(await fake.createRestoringCheckout(request)).toEqual({
      ok: false,
      error: "unreachable",
    });
  });
});
