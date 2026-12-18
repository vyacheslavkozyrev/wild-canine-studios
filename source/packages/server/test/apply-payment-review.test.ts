import { describe, expect, it, vi } from "vitest";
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
  confirmBalanceOrder,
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

async function startedOrder(options: Parameters<typeof setup>[0] = {}) {
  const s = await setup(options);
  await startBalancePayment(TOKEN, cookie(), NOW, s.context);
  const stored = await s.repositories.orders.getByBooking("b1");
  if (!stored.ok || stored.value === null) throw new Error("no order");
  return { ...s, order: stored.value };
}

const stripe = (order: { checkoutSessionId?: string | undefined }) =>
  ({
    kind: "stripe",
    sessionId: order.checkoutSessionId ?? "",
    amountCents: 7000,
    currency: "usd",
    eventId: "evt_1",
  }) as const;

const reviewOf = async (r: ReturnType<typeof createMemoryRepositories>) => {
  const found = await r.reviews.getByBooking("b1");
  return found.ok ? found.value : null;
};

const sender = (ok: boolean) =>
  vi.fn(async (input: unknown) => {
    void input;
    return ok
      ? { ok: true as const }
      : { ok: false as const, reason: "failed" };
  });

describe("F-22 the invitation on the paid path", () => {
  it("F-22 AC-001 a Stripe payment creates the invited review and sends the invitation", async () => {
    const { repositories, order } = await startedOrder();
    const sendEmail = sender(true);
    const result = await applyBalancePayment("b1", stripe(order), {
      repositories,
      now: NOW,
      email: { sendEmail } as never,
      siteUrl: "https://site.test",
      linkSecret: SECRET,
    });
    expect(result.kind).toBe("paid");
    const keys = sendEmail.mock.calls.map((c) => (c[0] as { key: string }).key);
    expect(keys).toContain("review-invitation");
    expect(keys.indexOf("review-invitation")).toBeGreaterThan(
      keys.indexOf("delivery"),
    );
    expect((await reviewOf(repositories))?.status).toBe("invited");
  });

  it("F-22 AC-002 a zero-balance confirm sends the invitation the same way", async () => {
    const { repositories, context } = await setup({ depositCents: 9000 });
    const sendEmail = sender(true);
    const result = await confirmBalanceOrder(TOKEN, cookie(), NOW, {
      ...context,
      siteUrl: "https://site.test",
      email: { sendEmail } as never,
    });
    expect(result.kind).toBe("confirmed");
    expect(
      sendEmail.mock.calls.some(
        (c) => (c[0] as { key: string }).key === "review-invitation",
      ),
    ).toBe(true);
    expect((await reviewOf(repositories))?.status).toBe("invited");
  });

  it("F-22 AC-003 a replayed payment sends the invitation once", async () => {
    const { repositories, order } = await startedOrder();
    const sendEmail = sender(true);
    const ctx = {
      repositories,
      now: NOW,
      email: { sendEmail } as never,
      siteUrl: "https://site.test",
      linkSecret: SECRET,
    };
    await applyBalancePayment("b1", stripe(order), ctx);
    await applyBalancePayment("b1", stripe(order), ctx);
    const count = sendEmail.mock.calls.filter(
      (c) => (c[0] as { key: string }).key === "review-invitation",
    ).length;
    expect(count).toBe(1);
  });

  it("F-22 AC-004 a failed invitation never undoes the payment", async () => {
    const { repositories, order } = await startedOrder();
    const result = await applyBalancePayment("b1", stripe(order), {
      repositories,
      now: NOW,
      email: { sendEmail: sender(false) } as never,
      siteUrl: "https://site.test",
      linkSecret: SECRET,
    });
    expect(result.kind).toBe("paid");
    const stored = await repositories.orders.getByBooking("b1");
    expect(stored.ok && stored.value?.status).toBe("paid");
    const b = await repositories.bookings.get("b1");
    expect(b.ok && b.value?.status).toBe("delivered");
  });
});
