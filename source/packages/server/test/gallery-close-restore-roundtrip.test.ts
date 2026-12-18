import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  PRICING_SETTINGS_ID,
  type BookingDocument,
  type GalleryDocument,
} from "@wcs/core";
import {
  closeDueGalleries,
  createFakePaymentGateway,
  createMemoryRepositories,
  handleStripeEvent,
  hashSecret,
  type GatewayEvent,
} from "../src/index.js";

// Closing through the job (nothing seeded by hand), then the restoring payment
// through the real webhook handler: the booking returns to what it was.

const at = "2026-12-14T10:00:00.000Z";
const CLOSE_1 = new Date("2026-12-20T10:00:00.000Z");
const DAY = 86_400_000;

const booking = (status: BookingDocument["status"]): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    status,
    language: "en",
    client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
    pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
    preferredTimes: [],
    reschedules: [],
    createdAt: at,
    updatedAt: at,
  }) as unknown as BookingDocument;

const gallery = (): GalleryDocument => ({
  id: "gallery-b1",
  type: "gallery",
  bookingId: "b1",
  linkTokenHash: hashSecret("tok"),
  passwordHash: "x",
  passwordVersion: 1,
  publishedAt: at,
  closesAt: "2026-12-19T10:00:00.000Z",
  deleteAfter: "2027-12-14T05:59:59.000Z",
  email: { state: "sent", sentAt: at },
  history: [{ kind: "published", by: "admin", at }],
  updatedAt: at,
  version: 1,
});

const paid = (n: number): GatewayEvent => ({
  kind: "checkout_completed",
  eventId: `evt_${n}`,
  sessionId: `cs_${n}`,
  paymentIntentId: `pi_${n}`,
  bookingId: "b1",
  paymentKind: "restoring",
  amountCents: 2500,
  currency: "usd",
  paid: true,
});

async function setup(status: BookingDocument["status"]) {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(booking(status));
  await repositories.galleries.put(gallery(), null);
  await repositories.pricingSettings.put({
    ...DEFAULT_PRICING_SETTINGS,
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    updatedAt: at,
  });
  const fake = createFakePaymentGateway();
  let n = 0;
  const close = (now: Date) => closeDueGalleries({ repositories, now });
  const pay = (event: GatewayEvent, now: Date) => {
    const signed = fake.signedWebhook(event);
    return handleStripeEvent(signed.rawBody, signed.signature, {
      repositories,
      gateway: fake,
      email: { sendEmail: async () => ({ ok: true as const }) },
      now,
      newId: () => `pay-${++n}`,
    });
  };
  const book = async () => {
    const r = await repositories.bookings.get("b1");
    return r.ok ? r.value : null;
  };
  const gal = async () => {
    const r = await repositories.galleries.getByBooking("b1");
    return r.ok ? r.value : null;
  };
  return { close, pay, book, gal };
}

describe("F-21 close then restore round trip", () => {
  it("F-21 AC-007 the closed booking keeps the state before closing", async () => {
    for (const status of ["delivered", "gallery_open"] as const) {
      const t = await setup(status);
      expect(await t.close(CLOSE_1)).toMatchObject({ closed: 1, failed: 0 });
      const stored = await t.book();
      expect(stored?.status).toBe("closed");
      expect(stored?.statusBeforeClose).toBe(status);
    }
  });

  it("F-21 AC-022 a delivered booking closed by the job returns to delivered after the restoring payment", async () => {
    const t = await setup("delivered");
    await t.close(CLOSE_1);
    const later = new Date(CLOSE_1.getTime() + DAY);
    expect(await t.pay(paid(1), later)).toEqual({
      status: "processed",
      outcome: "restored",
    });
    expect((await t.book())?.status).toBe("delivered");
    expect((await t.gal())?.reopenedUntil).toBeDefined();
  });

  it("F-21 AC-022 an open booking closed by the job returns to gallery_open after the restoring payment", async () => {
    const t = await setup("gallery_open");
    await t.close(CLOSE_1);
    const later = new Date(CLOSE_1.getTime() + DAY);
    expect(await t.pay(paid(1), later)).toEqual({
      status: "processed",
      outcome: "restored",
    });
    expect((await t.book())?.status).toBe("gallery_open");
  });

  it("F-21 AC-024 a booking closed again after a reopen returns to its state again", async () => {
    const t = await setup("delivered");
    await t.close(CLOSE_1);
    await t.pay(paid(1), new Date(CLOSE_1.getTime() + DAY));
    expect((await t.book())?.status).toBe("delivered");
    const reopenedUntil = new Date((await t.gal())?.reopenedUntil ?? "");

    const again = new Date(reopenedUntil.getTime() + DAY);
    expect(await t.close(again)).toMatchObject({ closed: 1, failed: 0 });
    const closed = await t.book();
    expect(closed?.status).toBe("closed");
    expect(closed?.statusBeforeClose).toBe("delivered");

    const second = new Date(again.getTime() + DAY);
    expect(await t.pay(paid(2), second)).toEqual({
      status: "processed",
      outcome: "restored",
    });
    expect((await t.book())?.status).toBe("delivered");
  });
});
