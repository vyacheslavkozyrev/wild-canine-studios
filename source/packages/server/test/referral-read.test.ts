import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  type BookingDocument,
  type OrderDocument,
  PRICING_SETTINGS_ID,
  type PayoutDocument,
  type ReferralShareDocument,
  type ReferrerDocument,
} from "@wcs/core";
import {
  createAdminContentReader,
  createContentReader,
  createMemoryRepositories,
  type Repositories,
} from "../src/index";

const at = "2026-12-08T10:00:00.000Z";

const referrer = (
  id: string,
  name: string,
  code: string,
  active = true,
): ReferrerDocument => ({
  id,
  type: "referrer",
  name,
  contact: "x@example.com",
  code,
  sharePercent: 10,
  active,
  updatedAt: at,
});

const share = (
  referrerId: string,
  bookingId: string,
  amountCents: number,
  earnedAt = at,
): ReferralShareDocument => ({
  id: `share-${bookingId}`,
  type: "referralShare",
  referrerId,
  bookingId,
  amountCents,
  earnedAt,
  updatedAt: earnedAt,
});

const payout = (
  referrerId: string,
  id: string,
  amountCents: number,
  paidAt: string,
): PayoutDocument => ({
  id,
  type: "payout",
  referrerId,
  amountCents,
  paidAt,
  updatedAt: at,
});

async function setup() {
  const repositories = createMemoryRepositories();
  await repositories.pricingSettings.put({
    ...DEFAULT_PRICING_SETTINGS,
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    referralDiscountPercent: 15,
    updatedAt: at,
  });
  await repositories.referrers.put(referrer("b", "bea", "BEA"));
  await repositories.referrers.put(referrer("a", "Al", "AL", false));
  await repositories.referralShares.append(share("a", "b1", 1000, at));
  await repositories.referralShares.append(
    share("a", "b2", 500, "2026-12-09T10:00:00.000Z"),
  );
  await repositories.payouts.append(payout("a", "p1", 400, "2026-12-09"));
  await repositories.payouts.append(payout("a", "p2", 100, "2026-12-10"));
  return repositories;
}

const broken = (repositories: Repositories, key: keyof Repositories) => {
  const fail = () => Promise.reject(new Error("down"));
  return {
    ...repositories,
    [key]: { get: fail, list: fail, put: fail, listByReferrer: fail },
  } as Repositories;
};

describe("F-13 AC-011 the admin referrer list", () => {
  it("F-13 AC-011 lists referrers in name order with earned, paid and owed", async () => {
    const reader = createAdminContentReader(await setup());
    const result = await reader.referrers();
    expect(
      result.ok && result.value.map((o) => [o.referrer.name, o.summary]),
    ).toEqual([
      ["Al", { earnedCents: 1500, paidCents: 500, owedCents: 1000 }],
      ["bea", { earnedCents: 0, paidCents: 0, owedCents: 0 }],
    ]);
  });

  it("F-13 AC-011 gives unavailable when a repository throws", async () => {
    for (const key of ["referrers", "referralShares", "payouts"] as const) {
      const reader = createAdminContentReader(broken(await setup(), key));
      const result = await reader.referrers();
      expect(result).toMatchObject({
        ok: false,
        error: { code: "unavailable" },
      });
    }
  });

  it("F-13 AC-011 says the amounts cannot be computed for a bad stored amount", async () => {
    const repositories = await setup();
    await repositories.referralShares.append(share("a", "b3", 1.5));
    const result = await createAdminContentReader(repositories).referrers();
    expect(result).toEqual({ ok: false, error: { code: "invalid_amount" } });
  });
});

describe("F-13 AC-009 AC-010 one referrer", () => {
  it("F-13 AC-009 returns the totals, shares and payouts newest first", async () => {
    const result = await createAdminContentReader(await setup()).referrer("a");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.referrer.code).toBe("AL");
    expect(result.value.summary.owedCents).toBe(1000);
    expect(result.value.shares.map((s) => s.bookingId)).toEqual(["b2", "b1"]);
    expect(result.value.payouts.map((p) => p.id)).toEqual(["p2", "p1"]);
  });

  it("F-13 AC-010 gives no referred bookings while the reader is empty", async () => {
    const result = await createAdminContentReader(await setup()).referrer("a");
    expect(result.ok && result.value.bookings).toEqual([]);
  });

  it("F-13 AC-010 gives a line for each referred booking", async () => {
    const repositories = await setup();
    const bookings = [
      {
        id: "b1",
        status: "completed",
        requestedAt: "2026-11-02T15:00:00.000Z",
        serviceName: "Pet portrait",
      },
      {
        id: "b9",
        status: "requested",
        requestedAt: "2026-11-01T15:00:00.000Z",
        serviceName: "Pet portrait",
      },
      {
        id: "b8",
        status: "declined",
        requestedAt: "2026-10-01T15:00:00.000Z",
        serviceName: "Pet portrait",
      },
    ] as const;
    const reader = createAdminContentReader({
      ...repositories,
      referredBookings: {
        listByReferrer: async () => ({ ok: true, value: bookings }),
      },
    } as unknown as Repositories);
    const result = await reader.referrer("a");
    expect(result.ok && result.value.bookings.map((b) => b.line)).toEqual([
      { kind: "earned", amountCents: 1000 },
      { kind: "not_earned_yet" },
      { kind: "no_share" },
    ]);
  });

  it("F-13 AC-009 lists referred bookings newest request first", async () => {
    const repositories = await setup();
    const at = (id: string, requestedAt: string) => ({
      id,
      status: "requested",
      requestedAt,
      serviceName: "Pet portrait",
    });
    const reader = createAdminContentReader({
      ...repositories,
      referredBookings: {
        listByReferrer: async () => ({
          ok: true,
          value: [
            at("b2", "2026-11-02T15:00:00.000Z"),
            at("b3", "2026-12-01T15:00:00.000Z"),
            at("b1", "2026-11-02T15:00:00.000Z"),
          ],
        }),
      },
    } as unknown as Repositories);
    const result = await reader.referrer("a");
    expect(result.ok && result.value.bookings.map((b) => b.booking.id)).toEqual(
      ["b3", "b1", "b2"],
    );
  });

  it("F-13 AC-009 gives not_found for an unknown id", async () => {
    const result = await createAdminContentReader(await setup()).referrer("zz");
    expect(result).toEqual({
      ok: false,
      error: { code: "not_found", documentType: "referrer" },
    });
  });

  it("F-13 AC-009 gives unavailable and invalid_amount as typed errors", async () => {
    for (const key of ["referralShares", "payouts", "referrers"] as const) {
      const result = await createAdminContentReader(
        broken(await setup(), key),
      ).referrer("a");
      expect(result).toMatchObject({
        ok: false,
        error: { code: "unavailable" },
      });
    }
    const repositories = await setup();
    await repositories.payouts.append(payout("a", "p3", 0.5, "2026-12-11"));
    expect(await createAdminContentReader(repositories).referrer("a")).toEqual({
      ok: false,
      error: { code: "invalid_amount" },
    });
  });
});

describe("F-13 AC-006 the public code check", () => {
  it("F-13 AC-006 accepts an active code in any case and gives the rate", async () => {
    const reader = createContentReader(await setup());
    for (const code of ["bea", "BEA", " Bea "]) {
      expect(await reader.checkReferralCode(code)).toEqual({
        ok: true,
        value: { valid: true, discountPercent: 15 },
      });
    }
  });

  it("F-13 AC-006 answers alike for an unknown, a turned-off and a blank code", async () => {
    const reader = createContentReader(await setup());
    for (const code of ["nope", "AL", ""]) {
      expect(await reader.checkReferralCode(code)).toEqual({
        ok: true,
        value: { valid: false },
      });
    }
  });

  it("F-13 AC-006 gives unavailable when the data cannot be read", async () => {
    for (const key of ["referrers", "pricingSettings"] as const) {
      const reader = createContentReader(broken(await setup(), key));
      expect(await reader.checkReferralCode("bea")).toMatchObject({
        ok: false,
        error: { code: "unavailable" },
      });
    }
  });
});

describe("F-19 AC-039 the referred booking reader", () => {
  it("F-19 AC-039 returns the paid time of a paid order and none before", async () => {
    const repositories = createMemoryRepositories();
    const booking = (id: string) =>
      ({
        id,
        type: "booking",
        status: "delivered",
        referral: { referrerId: "r1", discountPercent: 10 },
        terms: { name: { en: "Mini", es: "Mini" } },
        createdAt: at,
        updatedAt: at,
      }) as unknown as BookingDocument;
    await repositories.bookings.put(booking("b1"));
    await repositories.bookings.put(booking("b2"));
    const order = {
      id: "order-b1",
      type: "order",
      bookingId: "b1",
      galleryId: "g",
      chosenPhotoIds: [],
      status: "paid",
      paidAt: "2026-12-20T10:00:00.000Z",
      history: [],
      updatedAt: at,
      version: 1,
    } as unknown as OrderDocument;
    await repositories.orders.put(order, null);
    const listed = await repositories.referredBookings.listByReferrer("r1");
    expect(
      listed.ok &&
        [...listed.value]
          .sort((a, b) => (a.id < b.id ? -1 : 1))
          .map((b) => [b.id, b.paidAt]),
    ).toEqual([
      ["b1", "2026-12-20T10:00:00.000Z"],
      ["b2", undefined],
    ]);
  });
});
