import { describe, expect, it } from "vitest";
import { bookingTerms } from "../src/booking-terms";
import type { BookingTerms } from "../src/entities";
import {
  computeOrderTotals,
  countExtraPhotos,
  payableBalance,
} from "../src/order-total";
import { DEFAULT_PRICING_SETTINGS } from "../src/pricing";
import { LAUNCH_SERVICES } from "../src/services";

const settings = DEFAULT_PRICING_SETTINGS;

function launch(id: string): BookingTerms {
  const service = LAUNCH_SERVICES.find((s) => s.id === id);
  if (!service) throw new Error(`no launch service ${id}`);
  const terms = bookingTerms(service, settings);
  if (!terms.ok) throw new Error(`no terms for ${id}`);
  return terms.value;
}

const terms = (
  priceCents: number,
  photoCount: number,
  referralDiscountPercent = 10,
) => ({
  priceCents,
  photoCount,
  extraPhotoCents: 1000,
  referralDiscountPercent,
});

describe("order totals", () => {
  it.each([
    ["standard", false, 15, [20000, 0, 2000, 0, 18000]],
    ["standard", true, 18, [20000, 2000, 2000, 3000, 19000]],
    ["holiday-mini", true, 5, [10000, 1000, 2000, 0, 7000]],
    ["gotcha-day", true, 10, [17500, 1750, 2000, 0, 13750]],
  ] as const)(
    "F-04 AC-008 %s referred %s with %i selected",
    (id, referred, selectedPhotoCount, expected) => {
      const result = computeOrderTotals({
        terms: launch(id),
        referred,
        selectedPhotoCount,
        depositPaidCents: 2000,
      });
      const [service, discount, deposit, extras, balance] = expected;
      expect(result).toEqual({
        ok: true,
        value: {
          serviceCents: service,
          referralDiscountCents: discount,
          depositCreditedCents: deposit,
          extrasCents: extras,
          balanceCents: balance,
        },
      });
    },
  );

  it("F-04 AC-008 credits the deposit paid, not the deposit in the terms", () => {
    const terms: BookingTerms = { ...launch("standard"), depositCents: 3000 };
    const result = computeOrderTotals({
      terms,
      referred: false,
      selectedPhotoCount: 15,
      depositPaidCents: 1500,
    });
    expect(result.ok && result.value).toMatchObject({
      depositCreditedCents: 1500,
      balanceCents: 18500,
    });
  });

  it.each([
    [1995, 200],
    [1994, 199],
  ])(
    "F-04 AC-009 rounds the discount of %i at 10 %% half up to %i",
    (priceCents, discount) => {
      const result = computeOrderTotals({
        terms: terms(priceCents, 1),
        referred: true,
        selectedPhotoCount: 1,
        depositPaidCents: 0,
      });
      expect(result.ok && result.value.referralDiscountCents).toBe(discount);
    },
  );

  it("F-04 AC-009 never discounts extras", () => {
    const result = computeOrderTotals({
      terms: { ...launch("standard"), referralDiscountPercent: 50 },
      referred: true,
      selectedPhotoCount: 17,
      depositPaidCents: 2000,
    });
    expect(result.ok && result.value).toMatchObject({
      referralDiscountCents: 10000,
      extrasCents: 2000,
      balanceCents: 10000,
    });
  });

  it("F-04 AC-010 uses the rate stored in the booking's terms", () => {
    const input = {
      terms: launch("standard"),
      referred: true,
      selectedPhotoCount: 15,
      depositPaidCents: 2000,
    };
    const result = computeOrderTotals(input);
    expect(result.ok && result.value.referralDiscountCents).toBe(2000);
    const stored = { ...input.terms, referralDiscountPercent: 25 };
    const later = computeOrderTotals({ ...input, terms: stored });
    expect(later.ok && later.value.referralDiscountCents).toBe(5000);
  });

  it("F-04 AC-010 takes no discount for a booking without a referral", () => {
    const result = computeOrderTotals({
      terms: launch("standard"),
      referred: false,
      selectedPhotoCount: 15,
      depositPaidCents: 2000,
    });
    expect(result.ok && result.value.referralDiscountCents).toBe(0);
  });

  it.each([
    [15, 0, 0],
    [15, 3, 0],
    [15, 15, 0],
    [15, 16, 1000],
    [15, 18, 3000],
    [5, 8, 3000],
  ])(
    "F-04 AC-011 %i included, %i selected gives %i cents of extras",
    (photoCount, selectedPhotoCount, extrasCents) => {
      const result = computeOrderTotals({
        terms: terms(20000, photoCount),
        referred: false,
        selectedPhotoCount,
        depositPaidCents: 2000,
      });
      expect(result.ok && result.value.extrasCents).toBe(extrasCents);
      expect(countExtraPhotos(photoCount, selectedPhotoCount)).toEqual({
        ok: true,
        value: extrasCents / 1000,
      });
    },
  );

  const valid = {
    terms: terms(20000, 15),
    referred: true,
    selectedPhotoCount: 15,
    depositPaidCents: 2000,
  };
  it.each([
    [{ selectedPhotoCount: -1 }, "invalid_count", ["selectedPhotoCount"]],
    [{ selectedPhotoCount: 2.5 }, "invalid_count", ["selectedPhotoCount"]],
    [{ terms: terms(20000, 1.5) }, "invalid_count", ["terms", "photoCount"]],
    [{ terms: terms(-1, 15) }, "invalid_amount", ["terms", "priceCents"]],
    [{ terms: terms(199.5, 15) }, "invalid_amount", ["terms", "priceCents"]],
    [{ depositPaidCents: -2000 }, "invalid_amount", ["depositPaidCents"]],
    [{ depositPaidCents: 1999.5 }, "invalid_amount", ["depositPaidCents"]],
    [
      { terms: { ...terms(20000, 15), extraPhotoCents: 10.5 } },
      "invalid_amount",
      ["terms", "extraPhotoCents"],
    ],
    [
      { terms: terms(20000, 15, 10.5) },
      "invalid_percent",
      ["terms", "referralDiscountPercent"],
    ],
    [
      { terms: terms(20000, 15, -10) },
      "invalid_percent",
      ["terms", "referralDiscountPercent"],
    ],
    [
      { terms: terms(1000, 15) },
      "price_below_deposit",
      ["terms", "priceCents"],
    ],
    [
      {
        terms: terms(Number.MAX_SAFE_INTEGER, 0, 0),
        selectedPhotoCount: 1,
        depositPaidCents: 0,
      },
      "invalid_amount",
      ["selectedPhotoCount"],
    ],
  ] as const)("F-04 AC-012 rejects %o with %s", (change, code, path) => {
    expect(computeOrderTotals({ ...valid, ...change })).toEqual({
      ok: false,
      error: { code, path },
    });
  });
});

describe("payable balance", () => {
  it.each([
    [18000, 50, { kind: "pay", cents: 18000 }],
    [50, 50, { kind: "pay", cents: 50 }],
    [49, 50, { kind: "too_small", cents: 49 }],
    [1, 50, { kind: "too_small", cents: 1 }],
    [0, 50, { kind: "confirm" }],
  ] as const)(
    "F-19 AC-040 AC-042 balance %i with minimum %i",
    (balanceCents, min, expected) => {
      const result = payableBalance({ balanceCents }, min);
      expect(result).toEqual({ ok: true, value: expected });
    },
  );

  it("F-19 AC-043 rejects a fractional or negative amount", () => {
    expect(payableBalance({ balanceCents: 10.5 }, 50).ok).toBe(false);
    expect(payableBalance({ balanceCents: -1 }, 50).ok).toBe(false);
    expect(payableBalance({ balanceCents: 100 }, -1).ok).toBe(false);
  });
});
