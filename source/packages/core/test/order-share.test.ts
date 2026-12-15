import { describe, expect, it } from "vitest";
import {
  applyOrderPayment,
  attachCheckoutSession,
  balanceShare,
  changeSelection,
  freezeOrder,
  newOrder,
  type OrderDocument,
} from "../src/index";

const t0 = "2026-12-15T10:00:00.000Z";
const paidAt = new Date("2026-12-16T10:00:00.000Z");
const terms = {
  priceCents: 10000,
  photoCount: 2,
  extraPhotoCents: 1500,
  referralDiscountPercent: 10,
};

function ok<T>(r: { ok: boolean; value?: T }): T {
  if (!r.ok) throw new Error("expected ok");
  return r.value as T;
}

function order(paid: boolean): OrderDocument {
  const base = newOrder({ bookingId: "b-1", galleryId: "g-1", now: t0 });
  const chosen = ok(
    changeSelection(base, { photoIds: ["p1", "p2", "p3"], now: t0 }),
  ).order;
  const frozen = ok(
    freezeOrder(chosen, {
      terms,
      referred: true,
      depositPaidCents: 2000,
      readyPhotoCount: 5,
      now: t0,
    }),
  );
  const awaiting = ok(
    attachCheckoutSession(frozen, {
      sessionId: "cs_1",
      expiresAt: t0,
      now: t0,
    }),
  );
  if (!paid) return awaiting;
  return ok(
    applyOrderPayment(awaiting, {
      sessionId: "cs_1",
      amountCents: awaiting.frozen?.totals.balanceCents ?? 0,
      currency: "usd",
      paymentId: "pay-1",
      paidAt: t0,
    }),
  ).order;
}

const referral = { referrerId: "r-1", discountPercent: 10 };
const referrer = { id: "r-1", sharePercent: 10 };

function share(overrides: Record<string, unknown> = {}) {
  return balanceShare({
    order: order(true),
    booking: { status: "confirmed", referral },
    referrer,
    shareId: "sh-1",
    paidAt,
    ...overrides,
  });
}

describe("F-19 balance share", () => {
  it("AC-035 writes one share on the frozen price after the discount", () => {
    expect(ok(share())).toEqual({
      kind: "share",
      share: {
        id: "sh-1",
        referrerId: "r-1",
        bookingId: "b-1",
        amountCents: 900,
        earnedAt: paidAt,
      },
    });
  });

  it("AC-036 gives none without a referral and notes an unknown referrer", () => {
    expect(ok(share({ booking: { status: "confirmed" } }))).toEqual({
      kind: "none",
      reason: "no_referral",
    });
    expect(ok(share({ referrer: undefined }))).toEqual({
      kind: "none",
      reason: "referrer_unknown",
    });
    expect(ok(share({ referrer: { id: "r-9", sharePercent: 10 } }))).toEqual({
      kind: "none",
      reason: "referrer_unknown",
    });
  });

  it("AC-037 gives none for an unpaid order or a cancelled booking", () => {
    expect(ok(share({ order: order(false) }))).toEqual({
      kind: "none",
      reason: "no_share",
    });
    expect(
      ok(share({ booking: { status: "cancelled_by_studio", referral } })),
    ).toEqual({ kind: "none", reason: "no_share" });
  });

  it("AC-038 uses the referrer's percent now and the frozen service price", () => {
    const result = ok(share({ referrer: { id: "r-1", sharePercent: 20 } }));
    expect(result).toMatchObject({ share: { amountCents: 1800 } });
  });

  it("AC-043 reports an invalid percent as an error", () => {
    expect(share({ referrer: { id: "r-1", sharePercent: -1 } }).ok).toBe(false);
  });
});
