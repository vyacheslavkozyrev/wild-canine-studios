import { describe, expect, it, vi } from "vitest";
import {
  normalisePassword,
  type BookingDocument,
  type GalleryDocument,
  type PaymentDocument,
  type PhotoDocument,
} from "@wcs/core";
import {
  handleStripeEvent,
  createFakePaymentGateway,
  createInMemoryDeliveryZipQueue,
  notConfiguredDeliveryZipQueue,
  createMemoryRepositories,
  deriveLinkToken,
  hashSecret,
  setPhotoSelected,
  signUnlock,
  startBalancePayment,
  type GatewayEvent,
  type PayContext,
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
  const gateway = fake;
  const context: PayContext = { repositories, gateway, linkSecret: SECRET };
  for (const id of options.selected ?? ["p1", "p2"])
    await setPhotoSelected(TOKEN, cookie(), id, true, NOW, context);
  return { repositories, fake, context };
}

const checkoutEvent = (
  sessionId: string,
  overrides: Partial<
    Extract<GatewayEvent, { kind: "checkout_completed" }>
  > = {},
): GatewayEvent => ({
  kind: "checkout_completed",
  eventId: "evt_1",
  sessionId,
  paymentIntentId: "pi_1",
  bookingId: "b1",
  orderId: "order-b1",
  amountCents: 8000,
  currency: "usd",
  paid: true,
  ...overrides,
});

async function started(options: Parameters<typeof setup>[0] = {}) {
  const s = await setup(options);
  await startBalancePayment(TOKEN, cookie(), NOW, s.context);
  const stored = await s.repositories.orders.getByBooking("b1");
  const order = stored.ok ? stored.value : null;
  const send = (event: GatewayEvent, signature?: string) => {
    const signed = s.fake.signedWebhook(event);
    return handleStripeEvent(signed.rawBody, signature ?? signed.signature, {
      repositories: s.repositories,
      gateway: s.fake,
      email: { sendEmail: async () => ({ ok: true as const }) },
      siteUrl: "https://wild.example",
      linkSecret: SECRET,
      now: NOW,
      newId: () => "new-id",
    });
  };
  const good = (overrides = {}) =>
    checkoutEvent(order?.checkoutSessionId ?? "", {
      orderId: order?.id ?? "",
      ...overrides,
    });
  return { ...s, order, send, good };
}

const orderOf = async (r: ReturnType<typeof createMemoryRepositories>) => {
  const found = await r.orders.getByBooking("b1");
  return found.ok ? found.value : null;
};
const balancePayments = async (
  r: ReturnType<typeof createMemoryRepositories>,
) => {
  const listed = await r.payments.listByBooking("b1");
  return listed.ok ? listed.value.filter((p) => p.kind === "balance") : [];
};

describe("F-19 balance webhook", () => {
  it("F-19 AC-027 refuses an invalid signature and changes nothing", async () => {
    const { repositories, send, good } = await started();
    expect((await send(good(), "bad")).status).toBe("invalid_signature");
    expect((await orderOf(repositories))?.status).toBe("awaiting_payment");
    expect(await balancePayments(repositories)).toHaveLength(0);
  });

  it("F-19 AC-028 AC-034 marks the order paid, writes the payment and delivers the booking", async () => {
    const { repositories, send, good } = await started();
    expect(await send(good())).toEqual({
      status: "processed",
      outcome: "balance_paid",
    });
    const order = await orderOf(repositories);
    expect(order).toMatchObject({
      status: "paid",
      chosenPhotoIds: ["p1", "p2"],
    });
    expect(order?.history.map((h) => h.kind)).toContain("paid");
    const payments = await balancePayments(repositories);
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({
      status: "succeeded",
      amountCents: 8000,
      stripeEventIds: ["evt_1"],
      stripePaymentIntentId: "pi_1",
    });
    const booking = await repositories.bookings.get("b1");
    expect(booking.ok && booking.value?.status).toBe("delivered");
    expect(JSON.stringify(order)).not.toContain("ann@x.com");
  });

  it("F-19 AC-029 a replay or a second event for the session writes nothing more", async () => {
    const { repositories, send, good } = await started();
    await send(good());
    const version = (await orderOf(repositories))?.version;
    expect((await send(good())).status).toBe("duplicate");
    expect((await send(good({ eventId: "evt_2" }))).status).toBe("duplicate");
    expect(await balancePayments(repositories)).toHaveLength(1);
    expect((await orderOf(repositories))?.version).toBe(version);
  });

  it("F-19 AC-030 a wrong amount or currency changes nothing and is recorded once", async () => {
    const { repositories, send, good } = await started();
    for (const overrides of [{ amountCents: 100 }, { currency: "eur" }]) {
      const event = good({
        ...overrides,
        eventId: `evt_${overrides.amountCents ?? "eur"}`,
      });
      expect(await send(event)).toEqual({
        status: "processed",
        outcome: "balance_refused",
      });
      await send(event);
    }
    const order = await orderOf(repositories);
    expect(order?.status).toBe("awaiting_payment");
    expect(
      order?.history.filter((h) => h.kind === "payment_rejected"),
    ).toHaveLength(2);
    const payments = await balancePayments(repositories);
    expect(payments).toHaveLength(2);
    expect(payments.every((p) => p.status === "pending")).toBe(true);
    const booking = await repositories.bookings.get("b1");
    expect(booking.ok && booking.value?.status).toBe("gallery_open");
  });

  it("F-19 AC-024 a session that is not the current one does not pay the order", async () => {
    const { repositories, send, good } = await started();
    expect(await send(good({ sessionId: "cs_old" }))).toEqual({
      status: "processed",
      outcome: "balance_refused",
    });
    const order = await orderOf(repositories);
    expect(order?.status).toBe("awaiting_payment");
    expect(order?.history.at(-1)).toMatchObject({
      kind: "payment_rejected",
      reason: "invalid_order",
    });
  });

  it("F-19 AC-026 a payment in flight when the selection changed pays what was frozen", async () => {
    const { repositories, context, send, good } = await started();
    await setPhotoSelected(TOKEN, cookie(), "p3", true, NOW, context);
    expect((await orderOf(repositories))?.status).toBe("selecting");
    expect((await send(good())).status).toBe("processed");
    const order = await orderOf(repositories);
    expect(order).toMatchObject({
      status: "paid",
      chosenPhotoIds: ["p1", "p2"],
    });
  });

  it("F-19 AC-031 a payment for a booking no longer open is recorded and changes nothing", async () => {
    const { repositories, send, good } = await started();
    const found = await repositories.bookings.get("b1");
    if (found.ok && found.value !== null)
      await repositories.bookings.put({
        ...found.value,
        status: "cancelled_by_studio",
      });
    expect((await send(good())).status).toBe("processed");
    const order = await orderOf(repositories);
    expect(order?.status).toBe("awaiting_payment");
    expect(order?.history.at(-1)?.reason).toBe("booking_not_open");
    const booking = await repositories.bookings.get("b1");
    expect(booking.ok && booking.value?.status).toBe("cancelled_by_studio");
    expect((await balancePayments(repositories))[0]?.status).toBe("pending");
  });

  it("F-19 AC-031 an event for an unknown order is ignored", async () => {
    const { send, good } = await started();
    expect((await send(good({ orderId: "nope" }))).status).toBe("ignored");
  });

  it("F-19 AC-033 the stored payment and order hold no card data, password or token", async () => {
    const { repositories, send, good } = await started();
    await send(good());
    const text = JSON.stringify([
      await orderOf(repositories),
      await balancePayments(repositories),
    ]);
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain("ABCD2345");
    expect(text).not.toMatch(/card|4242/i);
  });
});

describe("F-20 delivery after the paid webhook", () => {
  async function paying(
    options: {
      zipQueue?: Parameters<typeof handleStripeEvent>[2]["zipQueue"];
      sendEmail?: ReturnType<typeof vi.fn>;
    } = {},
  ) {
    const s = await started();
    const sendEmail = options.sendEmail ?? vi.fn(async () => ({ ok: true }));
    const send = () => {
      const signed = s.fake.signedWebhook(s.good());
      return handleStripeEvent(signed.rawBody, signed.signature, {
        repositories: s.repositories,
        gateway: s.fake,
        email: { sendEmail } as never,
        ...(options.zipQueue === undefined
          ? {}
          : { zipQueue: options.zipQueue }),
        now: NOW,
        newId: () => "new-id",
        siteUrl: "https://wild.example",
        linkSecret: SECRET,
      } as never);
    };
    return { ...s, sendEmail, send };
  }

  it("F-20 AC-012 AC-013 a paid order becomes preparing, one zip message is sent, and a replay sends no second", async () => {
    const zipQueue = createInMemoryDeliveryZipQueue();
    const { repositories, send } = await paying({ zipQueue });
    expect((await send()).status).toBe("processed");
    expect((await orderOf(repositories))?.delivery?.zipState).toBe("preparing");
    expect(zipQueue.messages).toEqual([JSON.stringify({ bookingId: "b1" })]);
    await send();
    expect(zipQueue.messages).toHaveLength(1);
  });

  it("F-20 AC-012 a replay queues the zip of a paid order that has none, even after the email was sent", async () => {
    const zipQueue = createInMemoryDeliveryZipQueue();
    const { repositories, send } = await paying({ zipQueue });
    await send();
    const found = await repositories.orders.getByBooking("b1");
    if (!found.ok || found.value === null) throw new Error("no order");
    // An order paid by a build that had no zip step: delivery email recorded, no zip state.
    await repositories.orders.put(
      {
        ...found.value,
        delivery: { ...found.value.delivery, zipState: "none" },
        history: found.value.history.filter((e) => e.kind !== "zip_queued"),
        version: found.value.version + 1,
      },
      found.value.version,
    );
    zipQueue.messages.length = 0;
    await send();
    expect((await orderOf(repositories))?.delivery?.zipState).toBe("preparing");
    expect(zipQueue.messages).toHaveLength(1);
  });

  it("F-20 AC-024 AC-025 AC-027 the delivery email is sent once and recorded", async () => {
    const { repositories, send, sendEmail } = await paying({
      zipQueue: createInMemoryDeliveryZipQueue(),
    });
    await send();
    await send();
    const keys = (sendEmail.mock.calls as unknown as [{ key: string }][]).map(
      (c) => c[0].key,
    );
    expect(keys.filter((k) => k === "delivery")).toHaveLength(1);
    expect((await orderOf(repositories))?.delivery?.emailState).toBe("sent");
  });

  it("F-20 AC-046 with no queue configured the order is paid and stays preparing", async () => {
    const { repositories, send } = await paying({
      zipQueue: notConfiguredDeliveryZipQueue,
    });
    expect((await send()).status).toBe("processed");
    const order = await orderOf(repositories);
    expect(order?.status).toBe("paid");
    expect(order?.delivery?.zipState).toBe("preparing");
  });

  it("F-20 AC-028 a failed queue send marks the zip failed (storage_error) and, with a failed email, the payment stands", async () => {
    const zipQueue = createInMemoryDeliveryZipQueue();
    zipQueue.failWith = "unavailable";
    const { repositories, send } = await paying({
      zipQueue,
      sendEmail: vi.fn(async () => {
        throw new Error("boom");
      }),
    });
    expect((await send()).status).toBe("processed");
    const order = await orderOf(repositories);
    expect(order?.status).toBe("paid");
    expect(order?.delivery?.zipState).toBe("failed");
    expect(order?.delivery?.zipReason).toBe("storage_error");
    const booking = await repositories.bookings.get("b1");
    expect(booking.ok && booking.value?.status).toBe("delivered");
  });
});
