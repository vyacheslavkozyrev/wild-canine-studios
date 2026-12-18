import { describe, expect, it, vi } from "vitest";
import {
  normalisePassword,
  type BookingDocument,
  type GalleryDocument,
  type PaymentDocument,
  type PhotoDocument,
} from "@wcs/core";
import {
  applyBalancePayment,
  confirmBalanceOrder,
  createInMemoryDeliveryZipQueue,
  createFakePaymentGateway,
  createMemoryRepositories,
  createUnconfiguredGateway,
  deriveLinkToken,
  hashSecret,
  setPhotoSelected,
  signUnlock,
  startBalancePayment,
  type PayContext,
  type PaymentGateway,
} from "../src/index.js";

const NOW = new Date("2026-12-20T10:00:00.000Z");
const at = "2026-12-14T10:00:00.000Z";
const SECRET = "test-link-secret";
const TOKEN = deriveLinkToken("b1", SECRET);

const booking = (status: BookingDocument["status"]): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    status,
    language: "en",
    client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
    pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
    terms: {
      name: { en: "Mini", es: "Mini" },
      photoCount: 2,
      priceCents: 10000,
      extraPhotoCents: 1500,
      referralDiscountPercent: 0,
    },
    depositPaymentId: "dep1",
    preferredTimes: [],
    reschedules: [],
    createdAt: at,
    updatedAt: at,
  }) as unknown as BookingDocument;

const gallery = (): GalleryDocument => ({
  id: "gallery-b1",
  type: "gallery",
  bookingId: "b1",
  linkTokenHash: hashSecret(TOKEN),
  passwordHash: hashSecret(normalisePassword("ABCD2345"), new Uint8Array(16)),
  passwordVersion: 2,
  publishedAt: at,
  closesAt: "2027-02-12T05:59:59.000Z",
  deleteAfter: "2027-12-14T05:59:59.000Z",
  email: { state: "sent", sentAt: at },
  history: [],
  updatedAt: at,
  version: 1,
});

const photo = (id: string): PhotoDocument => ({
  id,
  type: "photo",
  bookingId: "b1",
  fileName: `${id}.jpg`,
  sizeBytes: 10,
  contentType: "image/jpeg",
  state: "ready",
  uploadedAt: at,
  updatedAt: at,
  version: 1,
});

const deposit = (amountCents: number): PaymentDocument => ({
  id: "dep1",
  type: "payment",
  bookingId: "b1",
  kind: "deposit",
  stripeEventIds: ["evt_dep"],
  amountCents,
  status: "succeeded",
  at,
  createdAt: at,
  updatedAt: at,
});

const cookie = () =>
  signUnlock(
    {
      bookingId: "b1",
      passwordVersion: 2,
      closesAt: new Date("2027-02-12T05:59:59.000Z"),
      path: "/en/gallery",
    },
    SECRET,
    NOW,
  )?.value;

async function setup(
  options: {
    depositCents?: number;
    gateway?: PaymentGateway;
    status?: BookingDocument["status"];
    selected?: readonly string[];
  } = {},
) {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(booking(options.status ?? "gallery_open"));
  await repositories.galleries.put(gallery(), null);
  await repositories.payments.put(deposit(options.depositCents ?? 2000));
  for (const id of ["p1", "p2", "p3"])
    await repositories.photos.put(photo(id), null);
  const fake = createFakePaymentGateway();
  const gateway = options.gateway ?? fake;
  const context: PayContext = { repositories, gateway, linkSecret: SECRET };
  for (const id of options.selected ?? ["p1", "p2"])
    await setPhotoSelected(TOKEN, cookie(), id, true, NOW, context);
  return { repositories, fake, context };
}

const pay = (context: PayContext, ...rest: [string | undefined] | []) =>
  startBalancePayment(
    TOKEN,
    rest.length === 0 ? cookie() : rest[0],
    NOW,
    context,
  );

describe("F-19 pay and confirm", () => {
  it("F-19 AC-015 freezes the selection and opens a session for exactly the balance core computed", async () => {
    const { repositories, fake, context } = await setup({
      selected: ["p1", "p2", "p3"],
    });
    const result = await pay(context);
    expect(result.kind).toBe("checkout");
    // 10000 service + 1500 extra - 2000 deposit
    expect(fake.balanceCheckouts).toHaveLength(1);
    const request = fake.balanceCheckouts[0]?.request;
    expect(request).toMatchObject({
      bookingId: "b1",
      amountCents: 9500,
      customerEmail: "ann@x.com",
      returnPath: `/en/gallery/${TOKEN}`,
      locale: "en",
    });
    const found = await repositories.orders.getByBooking("b1");
    const order = found.ok ? found.value : null;
    expect(order?.status).toBe("awaiting_payment");
    expect(order?.frozen).toMatchObject({
      includedCount: 2,
      extraCount: 1,
      totals: { balanceCents: 9500 },
    });
    expect(order?.checkoutSessionId).toBe("cs_fake_balance_1");
    expect(request?.orderId).toBe(order?.id);
  });

  it("F-19 AC-017 a second Pay returns the same address and opens one session", async () => {
    const { repositories, fake, context } = await setup();
    const results = await Promise.all([pay(context), pay(context)]);
    const again = await pay(context);
    const urls = [...results, again].map((r) =>
      r.kind === "checkout" ? r.url : r.kind,
    );
    expect(new Set(urls).size).toBe(1);
    expect(urls[0]).toMatch(/^https:/);
    expect(
      new Set(fake.balanceCheckouts.map((c) => c.idempotencyKey)).size,
    ).toBe(1);
    expect(
      new Set(fake.balanceCheckouts.map((c) => c.request.expiresAt)).size,
    ).toBe(1);
    const order = await repositories.orders.getByBooking("b1");
    expect(order.ok && order.value?.checkoutSessionId).toBe(
      "cs_fake_balance_1",
    );
  });

  it("F-19 AC-018 is refused, creating nothing, below the included count", async () => {
    const { repositories, fake, context } = await setup({ selected: ["p1"] });
    expect(await pay(context)).toEqual({ kind: "selection_short", missing: 1 });
    const order = await repositories.orders.getByBooking("b1");
    expect(order.ok && order.value?.status).toBe("selecting");
    expect(fake.balanceCheckouts).toHaveLength(0);
  });

  it("F-19 AC-018 is refused without the cookie, with the gallery closed and with no Stripe keys", async () => {
    const { fake, context } = await setup();
    expect((await pay(context, undefined)).kind).toBe("locked");
    expect(
      (
        await startBalancePayment(
          TOKEN,
          cookie(),
          new Date("2027-03-01T00:00:00.000Z"),
          context,
        )
      ).kind,
    ).toBe("closed");
    const unset = await setup({ gateway: createUnconfiguredGateway() });
    expect((await pay(unset.context)).kind).toBe("not_configured");
    const order = await unset.repositories.orders.getByBooking("b1");
    expect(order.ok && order.value?.status).toBe("selecting");
    expect(fake.balanceCheckouts).toHaveLength(0);
  });

  it("F-19 AC-018 is refused for a paid order", async () => {
    const { context } = await setup({ depositCents: 10000 });
    expect(
      (await confirmBalanceOrder(TOKEN, cookie(), NOW, context)).kind,
    ).toBe("confirmed");
    expect((await pay(context)).kind).toBe("order_paid");
  });

  it("F-19 AC-019 keeps the order awaiting payment when Stripe fails, and Try again works", async () => {
    const { repositories, fake, context } = await setup();
    fake.failWith("unreachable");
    expect(await pay(context)).toEqual({ kind: "payment_failed" });
    const order = await repositories.orders.getByBooking("b1");
    expect(order.ok && order.value?.status).toBe("awaiting_payment");
    expect(order.ok && order.value?.checkoutSessionId).toBeUndefined();
    fake.failWith(undefined);
    expect((await pay(context)).kind).toBe("checkout");
  });

  it("F-19 AC-040 a balance of 0 is not sent to Stripe; the page confirms instead", async () => {
    const { fake, context } = await setup({ depositCents: 10000 });
    expect(await pay(context)).toEqual({ kind: "confirm_required" });
    expect(fake.balanceCheckouts).toHaveLength(0);
  });

  it("F-19 AC-041 confirming makes the order paid, delivers the booking and is idempotent", async () => {
    const { repositories, fake, context } = await setup({
      depositCents: 10000,
    });
    expect(await confirmBalanceOrder(TOKEN, cookie(), NOW, context)).toEqual({
      kind: "confirmed",
    });
    const order = await repositories.orders.getByBooking("b1");
    expect(order.ok && order.value).toMatchObject({
      status: "paid",
      chosenPhotoIds: ["p1", "p2"],
      paidAt: NOW.toISOString(),
    });
    const stored = await repositories.bookings.get("b1");
    expect(stored.ok && stored.value?.status).toBe("delivered");
    const version = order.ok ? order.value?.version : undefined;
    expect(await confirmBalanceOrder(TOKEN, cookie(), NOW, context)).toEqual({
      kind: "confirmed",
    });
    const after = await repositories.orders.getByBooking("b1");
    expect(after.ok && after.value?.version).toBe(version);
    expect(fake.balanceCheckouts).toHaveLength(0);
  });

  it("F-20 AC-012 AC-025 confirming a zero balance queues the zip and sends the delivery email once", async () => {
    const { repositories, context } = await setup({ depositCents: 10000 });
    const zipQueue = createInMemoryDeliveryZipQueue();
    const sendEmail = vi.fn(async (input: { key: string }) => {
      void input;
      return { ok: true };
    });
    const full = {
      ...context,
      siteUrl: "https://wild.example",
      zipQueue,
      email: { sendEmail } as never,
    };
    await confirmBalanceOrder(TOKEN, cookie(), NOW, full);
    await confirmBalanceOrder(TOKEN, cookie(), NOW, full);
    const order = await repositories.orders.getByBooking("b1");
    expect(order.ok && order.value?.delivery?.zipState).toBe("preparing");
    expect(zipQueue.messages).toHaveLength(1);
    const keys = (sendEmail.mock.calls as unknown as [{ key: string }][]).map(
      (c) => c[0].key,
    );
    expect(keys.filter((k) => k === "delivery")).toHaveLength(1);
  });

  it("F-19 AC-041 a balance above 0 cannot be confirmed", async () => {
    const { context } = await setup();
    expect(
      (await confirmBalanceOrder(TOKEN, cookie(), NOW, context)).kind,
    ).toBe("payment_required");
  });

  it("F-19 AC-042 refuses a balance above 0 and under the Stripe minimum, creating nothing", async () => {
    const { repositories, fake, context } = await setup({
      depositCents: 9980,
    });
    expect(await pay(context)).toEqual({ kind: "too_small" });
    expect(await confirmBalanceOrder(TOKEN, cookie(), NOW, context)).toEqual({
      kind: "too_small",
    });
    const order = await repositories.orders.getByBooking("b1");
    expect(order.ok && order.value?.status).toBe("selecting");
    expect(fake.balanceCheckouts).toHaveLength(0);
  });

  it("F-19 AC-044 the shared apply path records the payment once and delivers the booking", async () => {
    const { repositories, context } = await setup();
    await pay(context);
    const stored = await repositories.orders.getByBooking("b1");
    const sessionId = stored.ok ? stored.value?.checkoutSessionId : undefined;
    const payment = {
      kind: "stripe" as const,
      sessionId: sessionId ?? "",
      amountCents: 8000,
      currency: "usd",
      paymentIntentId: "pi_1",
      eventId: "evt_1",
    };
    const first = await applyBalancePayment("b1", payment, {
      repositories,
      now: NOW,
    });
    expect(first).toMatchObject({ kind: "paid", changed: true });
    const second = await applyBalancePayment("b1", payment, {
      repositories,
      now: NOW,
    });
    expect(second).toMatchObject({ kind: "paid", changed: false });
    const payments = await repositories.payments.listByBooking("b1");
    expect(
      payments.ok && payments.value.filter((p) => p.kind === "balance"),
    ).toHaveLength(1);
    const booking = await repositories.bookings.get("b1");
    expect(booking.ok && booking.value?.status).toBe("delivered");
  });

  it("F-19 AC-044 a payment of the wrong amount is refused and noted in the order history", async () => {
    const { repositories, context } = await setup();
    await pay(context);
    const stored = await repositories.orders.getByBooking("b1");
    const result = await applyBalancePayment(
      "b1",
      {
        kind: "stripe",
        sessionId: stored.ok ? (stored.value?.checkoutSessionId ?? "") : "",
        amountCents: 100,
        currency: "usd",
        eventId: "evt_2",
      },
      { repositories, now: NOW },
    );
    expect(result).toEqual({
      kind: "rejected",
      reason: "invalid_amount",
    });
    const after = await repositories.orders.getByBooking("b1");
    expect(after.ok && after.value?.status).toBe("awaiting_payment");
    expect(after.ok && after.value?.history.at(-1)?.kind).toBe(
      "payment_rejected",
    );
  });
});
