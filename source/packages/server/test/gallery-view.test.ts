import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  PRICING_SETTINGS_ID,
  normalisePassword,
  previewBlobName,
  type BookingDocument,
  type GalleryDocument,
  type OrderDocument,
  type PaymentDocument,
  type PhotoDocument,
} from "@wcs/core";
import {
  createMemoryPreviewStore,
  createFakePaymentGateway,
  createMemoryRepositories,
  createUnconfiguredGateway,
  deriveLinkToken,
  galleryView,
  hashSecret,
  signUnlock,
  type GalleryViewContext,
} from "../src/index.js";

const NOW = new Date("2026-12-20T10:00:00.000Z");
const at = "2026-12-14T10:00:00.000Z";
const SECRET = "test-link-secret";
const TOKEN = deriveLinkToken("b1", SECRET);

const booking = (
  status: BookingDocument["status"] = "gallery_open",
): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    status,
    language: "es",
    client: { name: "Ann Marie Lee", email: "ann@x.com", phone: "1" },
    pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
    terms: {
      name: { en: "Mini", es: "Mini sesión" },
      photoCount: 10,
      priceCents: 10000,
      extraPhotoCents: 1000,
      referralDiscountPercent: 10,
    },
    preferredTimes: [],
    reschedules: [],
    createdAt: at,
    updatedAt: at,
  }) as unknown as BookingDocument;

const gallery = (over: Partial<GalleryDocument> = {}): GalleryDocument => ({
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
  ...over,
});

const photo = (
  id: string,
  state: PhotoDocument["state"],
  uploadedAt: string,
): PhotoDocument => ({
  id,
  type: "photo",
  bookingId: "b1",
  fileName: `${id}.jpg`,
  sizeBytes: 10,
  contentType: "image/jpeg",
  state,
  previewWidth: 1200,
  previewHeight: 800,
  uploadedAt,
  updatedAt: uploadedAt,
  version: 1,
});

const cookieFor = (version = 2) =>
  signUnlock(
    {
      bookingId: "b1",
      passwordVersion: version,
      closesAt: new Date("2027-02-12T05:59:59.000Z"),
      path: "/es/gallery",
    },
    SECRET,
    NOW,
  )?.value;

async function setup(
  options: {
    status?: BookingDocument["status"];
    gallery?: Partial<GalleryDocument>;
    photos?: PhotoDocument[];
  } = {},
) {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(booking(options.status));
  await repositories.galleries.put(gallery(options.gallery), null);
  await repositories.pricingSettings.put({
    ...DEFAULT_PRICING_SETTINGS,
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    updatedAt: at,
  });
  for (const p of options.photos ?? []) await repositories.photos.put(p, null);
  const previews = createMemoryPreviewStore();
  for (const p of options.photos ?? [])
    await previews.put(previewBlobName("b1", p.id), new Uint8Array([1]));
  const context: GalleryViewContext = {
    repositories,
    previews,
    linkSecret: SECRET,
  };
  return context;
}

const page = { offset: 0, limit: 50 };

describe("F-18 galleryView", () => {
  it("F-18 AC-026 shows the first name, pet, service and photo count from the booking's terms", async () => {
    const context = await setup();
    const result = await galleryView(TOKEN, cookieFor(), page, NOW, context);
    expect(result.kind).toBe("gallery");
    if (result.kind !== "gallery") return;
    expect(result.value).toMatchObject({
      firstName: "Ann",
      petName: "Rex",
      serviceName: "Mini sesión",
      photoCount: 10,
      language: "es",
    });
  });

  it("F-18 AC-027 gives the close date in the client's language", async () => {
    const context = await setup();
    const result = await galleryView(TOKEN, cookieFor(), page, NOW, context);
    if (result.kind !== "gallery") throw new Error("expected gallery");
    expect(result.value.closesAt).toBe("2027-02-12T05:59:59.000Z");
    expect(result.value.closesOn).toBe("jueves, 11 de febrero de 2027");
  });

  it("F-18 AC-030 lists only ready photos in upload order", async () => {
    const context = await setup({
      photos: [
        photo("p3", "ready", "2026-12-15T10:03:00.000Z"),
        photo("p1", "ready", "2026-12-15T10:01:00.000Z"),
        photo("p2", "failed", "2026-12-15T10:02:00.000Z"),
        photo("p4", "processing", "2026-12-15T10:04:00.000Z"),
      ],
    });
    const result = await galleryView(TOKEN, cookieFor(), page, NOW, context);
    if (result.kind !== "gallery") throw new Error("expected gallery");
    expect(result.value.photos.map((p) => p.id)).toEqual(["p1", "p3"]);
    expect(result.value.total).toBe(2);
    expect(result.value.photos[0]).toMatchObject({ width: 1200, height: 800 });
  });

  it("F-18 AC-030 a page of 200 photos is listed whole and a larger limit is capped", async () => {
    const photos = Array.from({ length: 200 }, (_, i) =>
      photo(
        `p${String(i).padStart(3, "0")}`,
        "ready",
        `2026-12-15T10:${String(Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}.000Z`,
      ),
    );
    const context = await setup({ photos });
    const result = await galleryView(
      TOKEN,
      cookieFor(),
      { offset: 0, limit: 5000 },
      NOW,
      context,
    );
    if (result.kind !== "gallery") throw new Error("expected gallery");
    expect(result.value.photos).toHaveLength(200);
    expect(result.value.page.limit).toBe(200);
  });

  it("F-18 AC-029 a preview link is issued for the preview blob only, never an original", async () => {
    const context = await setup({
      photos: [photo("p1", "ready", "2026-12-15T10:01:00.000Z")],
    });
    const result = await galleryView(TOKEN, cookieFor(), page, NOW, context);
    if (result.kind !== "gallery") throw new Error("expected gallery");
    const url = result.value.photos[0]?.previewUrl ?? "";
    expect(url).toContain("b1/p1.jpg");
    expect(url).not.toContain("originals");
    expect(JSON.stringify(result.value)).not.toContain("originals");
  });

  it("F-18 AC-016 a valid cookie does not open a gallery past its close date", async () => {
    const context = await setup({
      gallery: { closesAt: "2026-12-19T10:00:00.000Z" },
      photos: [photo("p1", "ready", "2026-12-15T10:01:00.000Z")],
    });
    const result = await galleryView(TOKEN, cookieFor(), page, NOW, context);
    expect(result).toMatchObject({
      kind: "closed",
      language: "es",
      closesAt: "2026-12-19T10:00:00.000Z",
    });
  });

  it("F-18 AC-013 a missing, forged or older-version cookie shows the password form", async () => {
    const context = await setup({
      photos: [photo("p1", "ready", "2026-12-15T10:01:00.000Z")],
    });
    for (const cookie of [undefined, "x.y", cookieFor(1)])
      expect(await galleryView(TOKEN, cookie, page, NOW, context)).toEqual({
        kind: "locked",
      });
  });

  it("F-18 AC-030 a page with NaN offset and limit falls back to the defaults", async () => {
    const context = await setup({
      photos: [photo("p1", "ready", "2026-12-15T10:01:00.000Z")],
    });
    const result = await galleryView(
      TOKEN,
      cookieFor(),
      { offset: Number.NaN, limit: Number.NaN },
      NOW,
      context,
    );
    if (result.kind !== "gallery") throw new Error("expected gallery");
    expect(result.value.photos).toHaveLength(1);
    expect(result.value.page).toEqual({ offset: 0, limit: 200 });
  });

  it("F-18 AC-012 an unknown token shows the unknown-link answer", async () => {
    const context = await setup();
    expect(await galleryView("nope", cookieFor(), page, NOW, context)).toEqual({
      kind: "unknown_link",
    });
  });

  it("F-18 AC-033 without the secret the view is unavailable", async () => {
    const context = await setup();
    expect(
      await galleryView(TOKEN, cookieFor(), page, NOW, {
        ...context,
        linkSecret: "",
      }),
    ).toEqual({ kind: "unavailable" });
  });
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

async function selecting(
  chosen: readonly string[],
  over: {
    booking?: Partial<BookingDocument>;
    deposit?: number;
    gateway?: GalleryViewContext["gateway"];
    terms?: Record<string, unknown>;
    photoCount?: number;
  } = {},
) {
  const photos = ["p1", "p2", "p3"].map((id, i) =>
    photo(id, "ready", `2026-12-15T10:0${i}:00.000Z`),
  );
  const context = await setup({ photos });
  const base = booking();
  await context.repositories.bookings.put({
    ...base,
    ...over.booking,
    depositPaymentId: "dep1",
    terms: {
      ...base.terms,
      photoCount: over.photoCount ?? 2,
      ...over.terms,
    },
  } as BookingDocument);
  await context.repositories.payments.put(deposit(over.deposit ?? 2000));
  if (chosen.length > 0)
    await context.repositories.orders.put(
      {
        id: "order-b1",
        type: "order",
        bookingId: "b1",
        galleryId: "gallery-b1",
        chosenPhotoIds: chosen,
        status: "selecting",
        history: [],
        updatedAt: at,
        version: 1,
      },
      null,
    );
  return {
    ...context,
    gateway: "gateway" in over ? over.gateway : createFakePaymentGateway(),
  };
}

const read = async (context: GalleryViewContext) => {
  const result = await galleryView(TOKEN, cookieFor(), page, NOW, context);
  if (result.kind !== "gallery") throw new Error("expected gallery");
  return result.value;
};

describe("F-19 galleryView selection", () => {
  it("F-19 AC-001 flags the chosen photos and counts them", async () => {
    const view = await read(await selecting(["p2"]));
    expect(view.photos.map((p) => [p.id, p.selected])).toEqual([
      ["p1", false],
      ["p2", true],
      ["p3", false],
    ]);
    expect(view.selection).toMatchObject({
      selectedCount: 1,
      includedCount: 2,
      extraCount: 0,
      chosenPhotoIds: ["p2"],
    });
  });

  it("F-19 AC-007 counts extras from the booking's terms", async () => {
    const view = await read(await selecting(["p1", "p2", "p3"]));
    expect(view.selection.extraCount).toBe(1);
  });

  it("F-19 AC-008 gives the extra photo price from the terms", async () => {
    const view = await read(await selecting([]));
    expect(view.selection.extraPhotoCents).toBe(1000);
  });

  it("F-19 AC-009 and AC-011 lists the lines with the deposit actually paid", async () => {
    const view = await read(
      await selecting(["p1", "p2", "p3"], {
        deposit: 2500,
        booking: {
          referral: { referrerId: "r1", code: "X", discountPercent: 10 },
        } as Partial<BookingDocument>,
      }),
    );
    expect(view.selection.lines.map((l) => l.kind)).toEqual([
      "service",
      "discount",
      "extras",
      "deposit",
      "balance",
    ]);
    expect(view.selection.totals).toMatchObject({
      serviceCents: 10000,
      depositCreditedCents: 2500,
      extrasCents: 1000,
      balanceCents: 10000 - 1000 - 2500 + 1000,
    });
  });

  it("F-19 AC-012 reports how many photos are missing and a payable balance", async () => {
    const view = await read(await selecting(["p1"]));
    expect(view.selection.missing).toBe(1);
    expect(view.selection.payable).toBe("pay");
  });

  it("F-19 AC-012 a gallery with fewer ready photos than included needs them all", async () => {
    const view = await read(
      await selecting(["p1", "p2", "p3"], { photoCount: 5 }),
    );
    expect(view.selection.missing).toBe(0);
  });

  it("F-19 AC-014 totals come from the booking's terms, not a later change", async () => {
    const view = await read(await selecting(["p1", "p2"]));
    expect(view.selection.totals.serviceCents).toBe(10000);
  });

  it("F-19 AC-012 a balance of 0 is confirm and a balance under the minimum is too_small", async () => {
    const zero = await read(await selecting(["p1", "p2"], { deposit: 10000 }));
    expect(zero.selection.payable).toBe("confirm");
    const small = await read(await selecting(["p1", "p2"], { deposit: 9980 }));
    expect(small.selection).toMatchObject({
      payable: "too_small",
      balanceCents: 20,
    });
  });

  it("F-19 AC-016 an unconfigured gateway is not_set_up", async () => {
    const view = await read(
      await selecting(["p1", "p2"], { gateway: createUnconfiguredGateway() }),
    );
    expect(view.selection.payable).toBe("not_set_up");
    const none = await read(
      await selecting(["p1", "p2"], { gateway: undefined }),
    );
    expect(none.selection.payable).toBe("not_set_up");
  });

  it("F-19 AC-032 reads the order status and the frozen totals", async () => {
    const context = await selecting(["p1", "p2"]);
    const stored = await context.repositories.orders.getByBooking("b1");
    if (!stored.ok || stored.value === null) throw new Error("no order");
    const totals = {
      serviceCents: 10000,
      referralDiscountCents: 0,
      depositCreditedCents: 2000,
      extrasCents: 0,
      balanceCents: 8000,
    };
    await context.repositories.orders.put(
      {
        ...stored.value,
        status: "paid",
        paidAt: at,
        frozen: {
          photoIds: ["p1", "p2"],
          includedCount: 2,
          extraCount: 0,
          totals,
        },
        version: 2,
      },
      1,
    );
    const view = await read(context);
    expect(view.selection.orderStatus).toBe("paid");
    expect(view.selection.totals).toEqual(totals);
  });

  it("F-19 AC-044 without an order the status is selecting", async () => {
    const view = await read(await selecting([]));
    expect(view.selection.orderStatus).toBe("selecting");
    expect(view.selection.selectedCount).toBe(0);
  });

  it.each([
    ["no order", undefined, false],
    ["an order only selecting", {}, false],
    [
      "a session voided by a change",
      { voided: { sessionId: "cs_1", frozen: undefined } },
      true,
    ],
    [
      "an unpaid session past its expiry",
      {
        status: "awaiting_payment",
        checkoutSessionId: "cs_1",
        checkoutExpiresAt: "2000-01-01T00:00:00.000Z",
      },
      true,
    ],
    [
      "an open session",
      {
        status: "awaiting_payment",
        checkoutSessionId: "cs_1",
        checkoutExpiresAt: "2999-01-01T00:00:00.000Z",
      },
      false,
    ],
  ])(
    "F-19 AC-020 sessionVoid is set for %s only when an earlier session is void",
    async (_name, change, expected) => {
      const context = await selecting(["p1", "p2"]);
      const stored = await context.repositories.orders.getByBooking("b1");
      if (!stored.ok || stored.value === null) throw new Error("no order");
      if (change !== undefined) {
        const order = { ...stored.value, ...change } as typeof stored.value;
        const frozen = {
          photoIds: ["p1", "p2"],
          includedCount: 2,
          extraCount: 0,
          totals: {
            serviceCents: 10000,
            referralDiscountCents: 0,
            depositCreditedCents: 2000,
            extrasCents: 0,
            balanceCents: 8000,
          },
        };
        await context.repositories.orders.put(
          {
            ...order,
            ...(order.status === "awaiting_payment" ? { frozen } : {}),
            version: 2,
          },
          1,
        );
      }
      const view = await read(context);
      expect(view.selection.sessionVoid).toBe(expected);
    },
  );

  it("F-20 AC-001 AC-033 AC-035 lists the delivered ids, the zip state and size for a paid order, never a link", async () => {
    const context = await setup({
      photos: [
        photo("p1", "ready", at),
        photo("p2", "ready", at),
        photo("p3", "processing", at),
      ],
    });
    await context.repositories.orders.put(
      {
        id: "order-b1",
        type: "order",
        bookingId: "b1",
        galleryId: "gallery-b1",
        chosenPhotoIds: ["p2", "p3"],
        status: "paid",
        paidAt: at,
        delivery: { zipState: "ready", zipSizeBytes: 1234 },
        history: [],
        createdAt: at,
        updatedAt: at,
        version: 1,
      } as unknown as OrderDocument,
      null,
    );
    const result = await galleryView(TOKEN, cookieFor(), page, NOW, context);
    if (result.kind !== "gallery") throw new Error("expected gallery");
    expect(result.value.delivery).toEqual({
      delivered: true,
      deliveredPhotoIds: ["p2"],
      deliveredCount: 1,
      zipState: "ready",
      zipSizeBytes: 1234,
    });
    expect(JSON.stringify(result.value.delivery)).not.toContain("http");
  });

  it("F-20 AC-006 delivers nothing before payment", async () => {
    const context = await setup({ photos: [photo("p1", "ready", at)] });
    const result = await galleryView(TOKEN, cookieFor(), page, NOW, context);
    if (result.kind !== "gallery") throw new Error("expected gallery");
    expect(result.value.delivery).toEqual({
      delivered: false,
      deliveredPhotoIds: [],
      deliveredCount: 0,
      zipState: "none",
    });
  });

  it("F-20 AC-022 shows a failed zip with its reason code", async () => {
    const context = await setup({ photos: [photo("p1", "ready", at)] });
    await context.repositories.orders.put(
      {
        id: "order-b1",
        type: "order",
        bookingId: "b1",
        galleryId: "gallery-b1",
        chosenPhotoIds: ["p1"],
        status: "paid",
        paidAt: at,
        delivery: { zipState: "failed", zipReason: "original_missing" },
        history: [],
        createdAt: at,
        updatedAt: at,
        version: 1,
      } as unknown as OrderDocument,
      null,
    );
    const result = await galleryView(TOKEN, cookieFor(), page, NOW, context);
    if (result.kind !== "gallery") throw new Error("expected gallery");
    expect(result.value.delivery).toMatchObject({
      zipState: "failed",
      zipReason: "original_missing",
    });
  });
});
