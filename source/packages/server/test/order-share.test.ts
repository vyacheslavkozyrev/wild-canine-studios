import { describe, expect, it } from "vitest";
import {
  normalisePassword,
  type BookingDocument,
  type GalleryDocument,
  type PaymentDocument,
  type PhotoDocument,
  type ReferrerDocument,
} from "@wcs/core";
import {
  applyBalancePayment,
  createFakePaymentGateway,
  createMemoryRepositories,
  deriveLinkToken,
  hashSecret,
  setPhotoSelected,
  signUnlock,
  startBalancePayment,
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
      referralDiscountPercent: 10,
    },
    referral: { referrerId: "r1", discountPercent: 10 },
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

const referrer = (sharePercent: number): ReferrerDocument => ({
  id: "r1",
  type: "referrer",
  name: "Sam",
  contact: "sam@x.com",
  code: "SAM",
  sharePercent,
  active: true,
  updatedAt: at,
});

async function setup(
  options: {
    depositCents?: number;
    status?: BookingDocument["status"];
    selected?: readonly string[];
  } = {},
) {
  const repositories = createMemoryRepositories();
  await repositories.referrers.put(referrer(10));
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

const orderOf = async (r: ReturnType<typeof createMemoryRepositories>) => {
  const found = await r.orders.getByBooking("b1");
  return found.ok ? found.value : null;
};

async function startedOrder(options: Parameters<typeof setup>[0] = {}) {
  const s = await setup(options);
  await startBalancePayment(TOKEN, cookie(), NOW, s.context);
  const stored = await s.repositories.orders.getByBooking("b1");
  if (!stored.ok || stored.value === null) throw new Error("no order");
  return { ...s, order: stored.value };
}

const sharesOf = async (r: ReturnType<typeof createMemoryRepositories>) => {
  const listed = await r.referralShares.listByReferrer("r1");
  return listed.ok ? listed.value : [];
};

const stripe = (order: { checkoutSessionId?: string | undefined }) =>
  ({
    kind: "stripe",
    sessionId: order.checkoutSessionId ?? "",
    amountCents: 7000,
    currency: "usd",
    eventId: "evt_1",
  }) as const;

describe("F-19 the referrer's share", () => {
  it("F-19 AC-035 writes one share when the balance is paid, from the price after the discount", async () => {
    const { repositories, order } = await startedOrder();
    const result = await applyBalancePayment("b1", stripe(order), {
      repositories,
      now: NOW,
    });
    expect(result.kind).toBe("paid");
    const shares = await sharesOf(repositories);
    expect(shares).toHaveLength(1);
    // 10000 - 10% = 9000; 10% of that is 900.
    expect(shares[0]).toMatchObject({
      referrerId: "r1",
      bookingId: "b1",
      amountCents: 900,
      earnedAt: NOW.toISOString(),
    });
  });

  it("F-19 AC-037 writes the share once, whatever is repeated", async () => {
    const { repositories, order } = await startedOrder();
    const ctx = { repositories, now: NOW };
    await applyBalancePayment("b1", stripe(order), ctx);
    await applyBalancePayment("b1", stripe(order), ctx);
    expect(await sharesOf(repositories)).toHaveLength(1);
  });

  it("F-19 AC-037 a retry finishes a share a first run did not write", async () => {
    const { repositories, order } = await startedOrder();
    const failing = {
      ...repositories,
      referralShares: {
        ...repositories.referralShares,
        append: async () => ({
          ok: false as const,
          error: { code: "unavailable" as const },
        }),
      },
    } as unknown as typeof repositories;
    const first = await applyBalancePayment("b1", stripe(order), {
      repositories: failing,
      now: NOW,
    });
    expect(first.kind).toBe("unavailable");
    expect((await orderOf(repositories))?.status).toBe("paid");
    expect(await sharesOf(repositories)).toHaveLength(0);
    const retry = await applyBalancePayment("b1", stripe(order), {
      repositories,
      now: NOW,
    });
    expect(retry.kind).toBe("paid");
    expect(await sharesOf(repositories)).toHaveLength(1);
  });

  it("F-19 AC-036 a booking without a referral code records no share", async () => {
    const { repositories, order } = await startedOrder();
    const stored = await repositories.bookings.get("b1");
    if (!stored.ok || stored.value === null) throw new Error("no booking");
    await repositories.bookings.put({
      ...stored.value,
      referral: undefined,
    } as unknown as BookingDocument);
    const result = await applyBalancePayment("b1", stripe(order), {
      repositories,
      now: NOW,
    });
    expect(result.kind).toBe("paid");
    expect(await sharesOf(repositories)).toHaveLength(0);
  });

  it("F-19 AC-036 an unknown referrer records no share, notes it once and the payment stands", async () => {
    const { repositories, order } = await startedOrder();
    const ghost = {
      ...repositories,
      referrers: {
        ...repositories.referrers,
        get: async () => ({ ok: true as const, value: null }),
      },
    } as unknown as typeof repositories;
    const ctx = { repositories: ghost, now: NOW };
    expect((await applyBalancePayment("b1", stripe(order), ctx)).kind).toBe(
      "paid",
    );
    await applyBalancePayment("b1", stripe(order), ctx);
    expect(await sharesOf(repositories)).toHaveLength(0);
    const noted = (await orderOf(repositories))?.history.filter(
      (h) => h.kind === "share_skipped",
    );
    expect(noted).toEqual([
      {
        kind: "share_skipped",
        at: NOW.toISOString(),
        reason: "referrer_unknown",
      },
    ]);
    expect((await orderOf(repositories))?.status).toBe("paid");
  });

  it("F-19 AC-037 a refused charge writes no share", async () => {
    const { repositories, order } = await startedOrder();
    await applyBalancePayment(
      "b1",
      { ...stripe(order), amountCents: 1 },
      { repositories, now: NOW },
    );
    expect(await sharesOf(repositories)).toHaveLength(0);
  });

  it("F-19 AC-037 a booking that is cancelled gets no share", async () => {
    const { repositories, order } = await startedOrder();
    const stored = await repositories.bookings.get("b1");
    if (!stored.ok || stored.value === null) throw new Error("no booking");
    await repositories.bookings.put({
      ...stored.value,
      status: "cancelled_by_studio",
    });
    const result = await applyBalancePayment("b1", stripe(order), {
      repositories,
      now: NOW,
    });
    expect(result.kind).toBe("rejected");
    expect(await sharesOf(repositories)).toHaveLength(0);
  });

  it("F-19 AC-038 uses the referrer's rate when the balance is paid, on the frozen price", async () => {
    const { repositories, order } = await startedOrder();
    await repositories.referrers.put(referrer(20));
    await applyBalancePayment("b1", stripe(order), { repositories, now: NOW });
    // 20% of the frozen 9000 after the discount.
    expect((await sharesOf(repositories))[0]?.amountCents).toBe(1800);
  });
});
