import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  PRICING_SETTINGS_ID,
  type BookingDocument,
  type GalleryDocument,
} from "@wcs/core";
import {
  createFakePaymentGateway,
  createMemoryRepositories,
  handleStripeEvent,
  hashSecret,
  type GatewayEvent,
} from "../src/index.js";

const NOW = new Date("2026-12-20T10:00:00.000Z");
const at = "2026-12-14T10:00:00.000Z";

const booking = (
  status: BookingDocument["status"] = "closed",
  extra: Partial<BookingDocument> = {},
): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    status,
    language: "en",
    client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
    pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
    preferredTimes: [],
    reschedules: [],
    statusBeforeClose: "delivered",
    createdAt: at,
    updatedAt: at,
    ...extra,
  }) as unknown as BookingDocument;

const gallery = (over: Partial<GalleryDocument> = {}): GalleryDocument => ({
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
  history: [{ kind: "closed", by: "system", at }],
  restoring: {
    checkoutSessionId: "cs_1",
    expiresAt: "2026-12-21T10:00:00.000Z",
  },
  updatedAt: at,
  version: 3,
  ...over,
});

const restoringEvent = (
  over: Partial<Extract<GatewayEvent, { kind: "checkout_completed" }>> = {},
): GatewayEvent => ({
  kind: "checkout_completed",
  eventId: "evt_1",
  sessionId: "cs_1",
  paymentIntentId: "pi_1",
  bookingId: "b1",
  paymentKind: "restoring",
  amountCents: 2500,
  currency: "usd",
  paid: true,
  ...over,
});

async function setup(
  options: {
    status?: BookingDocument["status"];
    booking?: Partial<BookingDocument>;
    gallery?: Partial<GalleryDocument>;
  } = {},
) {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(booking(options.status, options.booking));
  await repositories.galleries.put(gallery(options.gallery), null);
  await repositories.pricingSettings.put({
    ...DEFAULT_PRICING_SETTINGS,
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    updatedAt: at,
  });
  const fake = createFakePaymentGateway();
  let n = 0;
  const send = (event: GatewayEvent, signature?: string) => {
    const signed = fake.signedWebhook(event);
    return handleStripeEvent(signed.rawBody, signature ?? signed.signature, {
      repositories,
      gateway: fake,
      email: { sendEmail: async () => ({ ok: true as const }) },
      now: NOW,
      newId: () => `pay-${++n}`,
    });
  };
  const gal = async () => {
    const r = await repositories.galleries.getByBooking("b1");
    return r.ok ? r.value : null;
  };
  const book = async () => {
    const r = await repositories.bookings.get("b1");
    return r.ok ? r.value : null;
  };
  const payments = async () => {
    const r = await repositories.payments.listByBooking("b1");
    return r.ok ? r.value : [];
  };
  return { repositories, fake, send, gal, book, payments };
}

describe("F-21 restoring webhook", () => {
  it("F-21 AC-022 records the payment, sets reopenedUntil and returns a paid order to delivered", async () => {
    const t = await setup();
    expect(await t.send(restoringEvent())).toEqual({
      status: "processed",
      outcome: "restored",
    });
    expect((await t.book())?.status).toBe("delivered");
    const g = await t.gal();
    expect(g?.reopenedUntil).toBeDefined();
    expect(new Date(g?.reopenedUntil ?? "").getTime()).toBeGreaterThan(
      NOW.getTime(),
    );
    expect(g?.restoring).toBeUndefined();
    const [p] = await t.payments();
    expect(p).toMatchObject({
      kind: "restoring",
      amountCents: 2500,
      status: "succeeded",
      stripeCheckoutSessionId: "cs_1",
      stripePaymentIntentId: "pi_1",
      stripeEventIds: ["evt_1"],
    });
    expect(p?.needsRefund).toBeUndefined();
  });

  it("F-21 AC-022 returns an unpaid order to gallery_open", async () => {
    const t = await setup({ booking: { statusBeforeClose: "gallery_open" } });
    await t.send(restoringEvent());
    expect((await t.book())?.status).toBe("gallery_open");
  });

  it("F-21 AC-023 a bad signature, a missing one or a request of another kind changes nothing", async () => {
    const t = await setup();
    expect((await t.send(restoringEvent(), "bad")).status).toBe(
      "invalid_signature",
    );
    expect((await t.send(restoringEvent(), "")).status).toBe(
      "invalid_signature",
    );
    expect((await t.send(restoringEvent({ paid: false }))).status).toBe(
      "ignored",
    );
    expect((await t.send(restoringEvent({ currency: "eur" }))).status).toBe(
      "ignored",
    );
    expect((await t.book())?.status).toBe("closed");
    expect((await t.gal())?.reopenedUntil).toBeUndefined();
    expect(await t.payments()).toEqual([]);
  });

  it("F-21 AC-024 the same event twice records one payment and reopens once", async () => {
    const t = await setup();
    await t.send(restoringEvent());
    const first = await t.gal();
    expect(await t.send(restoringEvent())).toEqual({ status: "duplicate" });
    expect(await t.payments()).toHaveLength(1);
    expect(await t.gal()).toEqual(first);
    expect(first?.history.filter((h) => h.kind === "restored")).toHaveLength(1);
  });

  it("F-21 AC-024 the same session under another event id records one payment", async () => {
    const t = await setup();
    await t.send(restoringEvent());
    expect(await t.send(restoringEvent({ eventId: "evt_2" }))).toEqual({
      status: "duplicate",
    });
    expect(await t.payments()).toHaveLength(1);
  });

  it("F-21 AC-024 a retry finishes a first delivery that stopped after the payment was stored", async () => {
    const t = await setup();
    await t.repositories.payments.put({
      id: "pay-0",
      type: "payment",
      bookingId: "b1",
      kind: "restoring",
      stripeCheckoutSessionId: "cs_1",
      stripeEventIds: ["evt_1"],
      amountCents: 2500,
      status: "succeeded",
      at: NOW.toISOString(),
      createdAt: at,
      updatedAt: at,
    });
    expect(await t.send(restoringEvent())).toEqual({
      status: "processed",
      outcome: "restored",
    });
    expect((await t.book())?.status).toBe("delivered");
    expect(await t.payments()).toHaveLength(1);
  });

  it("F-21 AC-024 a retry moves a booking left closed after the gallery was stored", async () => {
    const t = await setup();
    await t.send(restoringEvent());
    const done = await t.book();
    if (done === null) throw new Error("booking missing");
    await t.repositories.bookings.put({ ...done, status: "closed" });
    expect((await t.send(restoringEvent())).status).toBe("processed");
    expect((await t.book())?.status).toBe("delivered");
    expect(
      (await t.gal())?.history.filter((h) => h.kind === "restored"),
    ).toHaveLength(1);
  });

  it("F-21 AC-025 keeps the password, the link and the access state of the gallery", async () => {
    const t = await setup();
    const before = await t.gal();
    await t.send(restoringEvent());
    const after = await t.gal();
    expect(after).toMatchObject({
      passwordHash: before?.passwordHash,
      passwordVersion: before?.passwordVersion,
      linkTokenHash: before?.linkTokenHash,
      closesAt: before?.closesAt,
      deleteAfter: before?.deleteAfter,
    });
  });

  it("F-21 AC-026 a second restoring reopens again, never past deleteAfter", async () => {
    const t = await setup();
    await t.send(restoringEvent());
    const first = await t.gal();
    const reopened = await t.book();
    if (reopened === null || first === null) throw new Error("missing");
    // The gallery closed again after the first reopening.
    await t.repositories.galleries.put(
      {
        ...first,
        closedAt: at,
        restoring: undefined,
        version: first.version + 1,
        deleteAfter: "2026-12-25T05:59:59.000Z",
      },
      first.version,
    );
    await t.repositories.bookings.put({ ...reopened, status: "closed" });
    expect(
      await t.send(restoringEvent({ eventId: "evt_2", sessionId: "cs_2" })),
    ).toEqual({ status: "processed", outcome: "restored" });
    const second = await t.gal();
    expect(second?.reopenedUntil).toBe("2026-12-25T05:59:59.000Z");
    expect(second?.history.filter((h) => h.kind === "restored")).toHaveLength(
      2,
    );
    expect(await t.payments()).toHaveLength(2);
  });

  it("F-21 AC-027 a payment for an open gallery is recorded, changes nothing and needs a refund", async () => {
    const t = await setup({ status: "gallery_open" });
    const before = await t.gal();
    expect(await t.send(restoringEvent())).toEqual({
      status: "processed",
      outcome: "restoring_refund_needed",
    });
    expect((await t.book())?.status).toBe("gallery_open");
    expect(await t.gal()).toEqual(before);
    const [p] = await t.payments();
    expect(p).toMatchObject({
      kind: "restoring",
      amountCents: 2500,
      needsRefund: "gallery_open",
    });
    expect(await t.send(restoringEvent())).toEqual({ status: "duplicate" });
    expect(await t.payments()).toHaveLength(1);
  });

  it.each([
    ["status expired", { status: "expired" as const }, {}],
    [
      "photosDeletedAt set",
      { status: "closed" as const },
      { photosDeletedAt: at },
    ],
    [
      "past deleteAfter",
      { status: "closed" as const },
      { deleteAfter: "2026-12-19T00:00:00.000Z" },
    ],
  ])(
    "F-21 AC-027 a payment when the photos are deleted (%s) is flagged and changes nothing",
    async (_name, options, over) => {
      const t = await setup({ ...options, gallery: over });
      expect((await t.send(restoringEvent())).status).toBe("processed");
      expect((await t.book())?.status).toBe(options.status);
      expect((await t.gal())?.reopenedUntil).toBeUndefined();
      expect((await t.payments())[0]?.needsRefund).toBe("photos_deleted");
    },
  );

  it("F-21 AC-028 a refund of a restoring payment is recorded and does not close the gallery", async () => {
    const t = await setup({ status: "gallery_open" });
    await t.send(restoringEvent());
    const [restoring] = await t.payments();
    if (restoring === undefined) throw new Error("payment missing");
    await t.repositories.payments.put({
      id: "refund-1",
      type: "payment",
      bookingId: "b1",
      kind: "refund",
      stripePaymentIntentId: "pi_1",
      stripeEventIds: [],
      amountCents: 2500,
      status: "pending",
      at,
      createdAt: at,
      updatedAt: at,
    });
    expect(
      await t.send({
        kind: "refund_updated",
        eventId: "evt_ref",
        paymentIntentId: "pi_1",
        amountCents: 2500,
        status: "succeeded",
      }),
    ).toEqual({ status: "processed", outcome: "refund_succeeded" });
    const refund = await t.repositories.payments.get("refund-1");
    expect(refund.ok && refund.value?.status).toBe("succeeded");
    expect((await t.book())?.status).toBe("gallery_open");
    expect((await t.gal())?.closedAt).toBeUndefined();
  });

  it("F-21 AC-029 the history entry holds only the kind, the time and the payment id", async () => {
    const t = await setup();
    await t.send(restoringEvent());
    const entry = (await t.gal())?.history.find((h) => h.kind === "restored");
    expect(entry).toEqual({
      kind: "restored",
      by: "payment",
      at: NOW.toISOString(),
      paymentId: "pay-1",
    });
    const stored = JSON.stringify(await t.gal());
    expect(stored).not.toContain("ann@x.com");
    expect(stored).not.toContain("Ann");
  });

  it("F-21 AC-029 an event for a booking that is gone is ignored", async () => {
    const t = await setup();
    await t.repositories.bookings.delete("b1");
    expect((await t.send(restoringEvent())).status).toBe("ignored");
    expect(await t.payments()).toHaveLength(0);
  });

  it("F-21 AC-029 no console line, result or stored payment holds a secret, an address or a name", async () => {
    const lines: string[] = [];
    const methods = ["log", "info", "warn", "error", "debug"] as const;
    const originals = methods.map((m) => console[m]);
    for (const m of methods) {
      console[m] = (...a: unknown[]) => void lines.push(JSON.stringify(a));
    }
    const results: unknown[] = [];
    const stored: unknown[] = [];
    try {
      for (const status of ["closed", "gallery_open"] as const) {
        const t = await setup({ status });
        results.push(await t.send(restoringEvent()));
        results.push(await t.send(restoringEvent()));
        results.push(await t.send(restoringEvent(), "bad-signature"));
        stored.push(await t.payments(), (await t.gal())?.history);
      }
    } finally {
      methods.forEach((m, i) => {
        console[m] = originals[i] as never;
      });
    }
    const everything = JSON.stringify([lines, results, stored]);
    for (const secret of ["ann@x.com", "Ann Lee", "Rex", "tok", "hash"]) {
      expect(everything).not.toContain(secret);
    }
    expect(lines).toEqual([]);
    expect(everything).toContain("restored");
  });
});
