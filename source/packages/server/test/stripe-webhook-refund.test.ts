import { describe, expect, it } from "vitest";
import type { PaymentDocument } from "@wcs/core";
import {
  createFakePaymentGateway,
  createMemoryRepositories,
  handleStripeEvent,
  type GatewayEvent,
} from "../src/index";

const now = new Date("2026-12-04T18:00:00Z");
const at = "2026-12-03T18:00:00.000Z";

const refundPayment = (
  extra: Partial<PaymentDocument> = {},
): PaymentDocument => ({
  id: "refund-pay-1",
  type: "payment",
  bookingId: "b-1",
  kind: "refund",
  stripePaymentIntentId: "pi_1",
  stripeRefundId: "re_1",
  stripeEventIds: [],
  amountCents: 2000,
  status: "pending",
  at,
  createdAt: at,
  updatedAt: at,
  ...extra,
});

const deposit: PaymentDocument = {
  ...refundPayment({ id: "pay-1", kind: "deposit", status: "succeeded" }),
  stripeEventIds: ["evt_1"],
};
delete (deposit as { stripeRefundId?: string }).stripeRefundId;

const refundEvent = (extra: object = {}): GatewayEvent => ({
  kind: "refund_updated",
  eventId: "evt_r1",
  refundId: "re_1",
  paymentIntentId: "pi_1",
  amountCents: 2000,
  status: "succeeded",
  ...extra,
});

async function setup(payments: PaymentDocument[] = [deposit, refundPayment()]) {
  const repositories = createMemoryRepositories();
  for (const payment of payments) await repositories.payments.put(payment);
  const gateway = createFakePaymentGateway();
  const hook = (event: GatewayEvent) => {
    const { rawBody, signature } = gateway.signedWebhook(event);
    return handleStripeEvent(rawBody, signature, {
      repositories,
      gateway,
      email: { sendEmail: async () => ({ ok: true }) } as never,
      now,
      newId: () => "x",
    });
  };
  const all = async () => {
    const listed = await repositories.payments.listByBooking("b-1");
    return listed.ok ? listed.value : [];
  };
  return { hook, all };
}

describe("handleStripeEvent, refund", () => {
  it.each([
    ["succeeded", "refund_succeeded"],
    ["failed", "refund_failed"],
  ] as const)(
    "F-16 AC-033 finishes the pending refund as %s",
    async (status, outcome) => {
      const t = await setup();
      expect(await t.hook(refundEvent({ status }))).toEqual({
        status: "processed",
        outcome,
      });
      expect((await t.all()).find((p) => p.kind === "deposit")).toEqual(
        deposit,
      );
      const refund = (await t.all()).find((p) => p.kind === "refund");
      expect(refund).toMatchObject({
        status,
        stripeEventIds: ["evt_r1"],
        updatedAt: now.toISOString(),
      });
    },
  );

  it("F-16 AC-033 finds the refund by the payment intent when the event names no refund id", async () => {
    const t = await setup();
    const { refundId: _omitted, ...event } = refundEvent() as Extract<
      GatewayEvent,
      { kind: "refund_updated" }
    >;
    void _omitted;
    expect((await t.hook(event)).status).toBe("processed");
    expect((await t.all()).find((p) => p.kind === "refund")?.status).toBe(
      "succeeded",
    );
  });

  it("F-16 AC-033 finishes a studio-cancel refund that has no refund id stored yet, and stores the id", async () => {
    const refund = refundPayment();
    delete (refund as { stripeRefundId?: string }).stripeRefundId;
    const t = await setup([deposit, refund]);
    expect((await t.hook(refundEvent())).status).toBe("processed");
    expect((await t.all()).find((p) => p.kind === "refund")).toMatchObject({
      status: "succeeded",
      stripeRefundId: "re_1",
    });
  });

  it("F-16 AC-033 never finishes the deposit payment when only it is pending", async () => {
    const t = await setup([{ ...deposit, status: "pending" }]);
    expect(await t.hook(refundEvent())).toEqual({ status: "ignored" });
    expect((await t.all())[0]?.status).toBe("pending");
  });

  it("F-16 AC-022 a repeated refund event changes nothing", async () => {
    const t = await setup();
    await t.hook(refundEvent());
    const before = await t.all();
    expect(await t.hook(refundEvent())).toEqual({ status: "duplicate" });
    expect(await t.all()).toEqual(before);
  });

  it("F-16 AC-033 a refund finished once is not finished again by another event", async () => {
    const t = await setup();
    await t.hook(refundEvent());
    const before = await t.all();
    expect(
      await t.hook(refundEvent({ eventId: "evt_r2", status: "failed" })),
    ).toEqual({ status: "duplicate" });
    expect(await t.all()).toEqual(before);
  });

  it.each([
    ["a refund still pending", { status: "pending" }],
    ["an event without a payment intent", { paymentIntentId: undefined }],
    ["an unknown payment intent", { paymentIntentId: "pi_none" }],
    ["another refund id", { refundId: "re_other" }],
  ])("F-16 AC-033 acknowledges and ignores %s", async (_name, change) => {
    const t = await setup();
    const before = await t.all();
    expect(await t.hook(refundEvent(change))).toEqual({ status: "ignored" });
    expect(await t.all()).toEqual(before);
  });
});
