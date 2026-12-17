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
  createUnconfiguredGateway,
  deriveLinkToken,
  hashSecret,
  startRestoring,
  type PaymentGateway,
} from "../src/index.js";

const NOW = new Date("2026-12-20T10:00:00.000Z");
const at = "2026-12-14T10:00:00.000Z";
const TOKEN = deriveLinkToken("b1", "test-link-secret");

const booking = (
  status: BookingDocument["status"] = "closed",
  language: "en" | "es" = "es",
): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    status,
    language,
    client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
    pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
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
  passwordHash: "x",
  passwordVersion: 1,
  publishedAt: at,
  closesAt: "2026-12-19T10:00:00.000Z",
  deleteAfter: "2027-12-14T05:59:59.000Z",
  email: { state: "sent", sentAt: at },
  history: [],
  updatedAt: at,
  version: 1,
  ...over,
});

async function setup(
  options: {
    status?: BookingDocument["status"];
    gallery?: Partial<GalleryDocument>;
    gateway?: PaymentGateway;
    feeCents?: number;
  } = {},
) {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(booking(options.status));
  await repositories.galleries.put(gallery(options.gallery), null);
  await repositories.pricingSettings.put({
    ...DEFAULT_PRICING_SETTINGS,
    ...(options.feeCents === undefined
      ? {}
      : { restoringFeeCents: options.feeCents }),
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    updatedAt: at,
  });
  const fake = createFakePaymentGateway();
  return {
    fake,
    repositories,
    context: { repositories, gateway: options.gateway ?? fake },
  };
}

describe("F-21 startRestoring", () => {
  it("F-21 AC-014 opens a restoring checkout for the fee of the setting, read on the server", async () => {
    const { context, fake } = await setup({ feeCents: 3500 });
    const result = await startRestoring(TOKEN, NOW, context);
    expect(result.kind).toBe("checkout");
    expect(fake.restoringCheckouts).toHaveLength(1);
    const { request } = fake.restoringCheckouts[0] ?? {};
    expect(request).toMatchObject({
      bookingId: "b1",
      amountCents: 3500,
      customerEmail: "ann@x.com",
      locale: "es",
      returnPath: `/es/gallery/${TOKEN}`,
    });
    expect(Number.isInteger(request?.amountCents)).toBe(true);
  });

  it("F-21 AC-014 the session lasts between 30 minutes and 24 hours, in Unix seconds", async () => {
    const { context, fake } = await setup();
    await startRestoring(TOKEN, NOW, context);
    const expiresAt = fake.restoringCheckouts[0]?.request.expiresAt ?? 0;
    const ahead = expiresAt - Math.floor(NOW.getTime() / 1000);
    expect(ahead).toBeGreaterThanOrEqual(30 * 60);
    expect(ahead).toBeLessThanOrEqual(24 * 60 * 60);
  });

  it("F-21 AC-019 the amount is the integer cents of core's fee and the call takes no fee argument", async () => {
    const { context, fake } = await setup();
    await startRestoring(TOKEN, NOW, context);
    expect(fake.restoringCheckouts[0]?.request.amountCents).toBe(
      DEFAULT_PRICING_SETTINGS.restoringFeeCents,
    );
    expect(startRestoring.length).toBe(3);
  });

  it("F-21 AC-015 refuses an open gallery with no Stripe call", async () => {
    for (const status of ["gallery_open", "delivered"] as const) {
      const { context, fake } = await setup({
        status,
        gallery: { closesAt: "2027-01-19T10:00:00.000Z" },
      });
      expect(await startRestoring(TOKEN, NOW, context)).toEqual({
        kind: "not_available",
      });
      expect(fake.restoringCheckouts).toHaveLength(0);
    }
  });

  it("F-21 AC-015 refuses an expired booking, a gallery past deleteAfter and a purged one", async () => {
    const cases = [
      { status: "expired" as const },
      {
        status: "closed" as const,
        gallery: { deleteAfter: "2026-12-19T12:00:00.000Z" },
      },
      {
        status: "closed" as const,
        gallery: { photosDeletedAt: "2026-12-19T12:00:00.000Z" },
      },
    ];
    for (const options of cases) {
      const { context, fake } = await setup(options);
      expect(await startRestoring(TOKEN, NOW, context)).toEqual({
        kind: "not_available",
      });
      expect(fake.restoringCheckouts).toHaveLength(0);
    }
  });

  it("F-21 AC-015 a closed date without the job having run yet is refused", async () => {
    const { context, fake } = await setup({ status: "gallery_open" });
    expect(await startRestoring(TOKEN, NOW, context)).toEqual({
      kind: "not_available",
    });
    expect(fake.restoringCheckouts).toHaveLength(0);
  });

  it("F-21 AC-015 answers not_configured when payments are not set up", async () => {
    const { context } = await setup({ gateway: createUnconfiguredGateway() });
    expect(await startRestoring(TOKEN, NOW, context)).toEqual({
      kind: "not_configured",
    });
  });

  it("F-21 AC-012 an unknown token answers unknown_link and calls nothing", async () => {
    const { context, fake } = await setup();
    expect(await startRestoring("nope", NOW, context)).toEqual({
      kind: "unknown_link",
    });
    expect(fake.restoringCheckouts).toHaveLength(0);
  });

  it("F-21 AC-016 a second Pay voids the earlier unpaid session and keeps one open", async () => {
    const { context, fake, repositories } = await setup();
    const first = await startRestoring(TOKEN, NOW, context);
    const second = await startRestoring(TOKEN, NOW, context);
    expect(first.kind).toBe("checkout");
    expect(second.kind).toBe("checkout");
    expect(fake.expired).toEqual(["cs_fake_restoring_1"]);
    const stored = await repositories.galleries.getByBooking("b1");
    expect(stored.ok && stored.value?.restoring?.checkoutSessionId).toBe(
      "cs_fake_restoring_2",
    );
  });

  it("F-21 AC-016 a session that ran out is not expired again", async () => {
    const { context, fake } = await setup({
      gallery: {
        restoring: {
          checkoutSessionId: "cs_old",
          expiresAt: "2026-12-19T10:00:00.000Z",
        },
      },
    });
    expect((await startRestoring(TOKEN, NOW, context)).kind).toBe("checkout");
    expect(fake.expired).toEqual([]);
  });

  it("F-21 AC-016 when the earlier session cannot be voided no second one opens", async () => {
    const { context, fake } = await setup({
      gallery: {
        restoring: {
          checkoutSessionId: "cs_old",
          expiresAt: "2026-12-21T10:00:00.000Z",
        },
      },
    });
    fake.failWith("unreachable");
    expect(await startRestoring(TOKEN, NOW, context)).toEqual({
      kind: "payment_failed",
    });
    expect(fake.restoringCheckouts).toHaveLength(0);
  });

  it("F-21 AC-014 a failed Stripe call answers payment_failed and stores nothing", async () => {
    const { context, fake, repositories } = await setup();
    fake.failWith("unreachable");
    expect(await startRestoring(TOKEN, NOW, context)).toEqual({
      kind: "payment_failed",
    });
    const stored = await repositories.galleries.getByBooking("b1");
    expect(stored.ok && stored.value?.restoring).toBeUndefined();
  });

  it("F-21 AC-016 a version conflict retries and voids the session that was not stored", async () => {
    const { context, fake, repositories } = await setup();
    const put = repositories.galleries.put.bind(repositories.galleries);
    let calls = 0;
    repositories.galleries.put = async (document, expected) => {
      calls += 1;
      if (calls > 1) return put(document, expected);
      // A concurrent write moves the version before ours lands.
      await put(
        { ...document, restoring: undefined, version: document.version + 1 },
        expected,
      );
      return put(document, expected);
    };
    const result = await startRestoring(TOKEN, NOW, context);
    expect(result.kind).toBe("checkout");
    expect(fake.restoringCheckouts).toHaveLength(2);
    expect(fake.expired).toEqual(["cs_fake_restoring_1"]);
    const stored = await repositories.galleries.getByBooking("b1");
    expect(stored.ok && stored.value?.restoring?.checkoutSessionId).toBe(
      "cs_fake_restoring_2",
    );
  });
});
