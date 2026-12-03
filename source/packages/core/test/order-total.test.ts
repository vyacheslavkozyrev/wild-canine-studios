import { describe, expect, it } from "vitest";
import { computeOrderTotals, countExtraPhotos } from "../src/order-total";
import { DEFAULT_PRICING_SETTINGS } from "../src/pricing";
import { LAUNCH_SERVICES } from "../src/services";

function launch(id: string) {
  const service = LAUNCH_SERVICES.find((s) => s.id === id);
  if (!service) throw new Error(`no launch service ${id}`);
  return service;
}

const settings = DEFAULT_PRICING_SETTINGS;
const tenPercent = { discountPercent: 10 };

describe("order totals", () => {
  it.each([
    ["standard", undefined, 15, [20000, 0, 2000, 0, 18000]],
    ["standard", tenPercent, 18, [20000, 2000, 2000, 3000, 19000]],
    ["holiday-mini", tenPercent, 5, [10000, 1000, 2000, 0, 7000]],
    ["gotcha-day", tenPercent, 10, [17500, 1750, 2000, 0, 13750]],
  ] as const)(
    "F-04 AC-008 %s with referral %o and %i selected",
    (id, referral, selectedPhotoCount, expected) => {
      const result = computeOrderTotals({
        service: launch(id),
        ...(referral ? { referral } : {}),
        selectedPhotoCount,
        depositPaidCents: 2000,
        settings,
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

  it("F-04 AC-008 credits the deposit paid, not the current setting", () => {
    const changed = { ...settings, depositCents: 3000 };
    const result = computeOrderTotals({
      service: launch("standard"),
      selectedPhotoCount: 15,
      depositPaidCents: 1500,
      settings: changed,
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
        service: { priceCents, photoCount: 1 },
        referral: tenPercent,
        selectedPhotoCount: 1,
        depositPaidCents: 0,
        settings: { extraPhotoCents: 1000 },
      });
      expect(result.ok && result.value.referralDiscountCents).toBe(discount);
    },
  );

  it("F-04 AC-009 never discounts extras", () => {
    const result = computeOrderTotals({
      service: launch("standard"),
      referral: { discountPercent: 50 },
      selectedPhotoCount: 17,
      depositPaidCents: 2000,
      settings,
    });
    expect(result.ok && result.value).toMatchObject({
      referralDiscountCents: 10000,
      extrasCents: 2000,
      balanceCents: 10000,
    });
  });

  it("F-04 AC-010 uses the rate stored on the booking, not the setting", () => {
    const input = {
      service: launch("standard"),
      referral: tenPercent,
      selectedPhotoCount: 15,
      depositPaidCents: 2000,
    };
    const before = computeOrderTotals({ ...input, settings });
    const changed = { ...settings, referralDiscountPercent: 25 };
    const after = computeOrderTotals({ ...input, settings: changed });
    expect(after).toEqual(before);
    expect(before.ok && before.value.referralDiscountCents).toBe(2000);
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
        service: { priceCents: 20000, photoCount },
        selectedPhotoCount,
        depositPaidCents: 2000,
        settings,
      });
      expect(result.ok && result.value.extrasCents).toBe(extrasCents);
      expect(countExtraPhotos(photoCount, selectedPhotoCount)).toEqual({
        ok: true,
        value: extrasCents / 1000,
      });
    },
  );

  const valid = {
    service: { priceCents: 20000, photoCount: 15 },
    referral: tenPercent,
    selectedPhotoCount: 15,
    depositPaidCents: 2000,
    settings,
  };
  it.each([
    [{ selectedPhotoCount: -1 }, "invalid_count", ["selectedPhotoCount"]],
    [{ selectedPhotoCount: 2.5 }, "invalid_count", ["selectedPhotoCount"]],
    [
      { service: { priceCents: 20000, photoCount: 1.5 } },
      "invalid_count",
      ["photoCount"],
    ],
    [
      { service: { priceCents: -1, photoCount: 15 } },
      "invalid_amount",
      ["service", "priceCents"],
    ],
    [
      { service: { priceCents: 199.5, photoCount: 15 } },
      "invalid_amount",
      ["service", "priceCents"],
    ],
    [{ depositPaidCents: -2000 }, "invalid_amount", ["depositPaidCents"]],
    [{ depositPaidCents: 1999.5 }, "invalid_amount", ["depositPaidCents"]],
    [
      { settings: { ...settings, extraPhotoCents: 10.5 } },
      "invalid_amount",
      ["settings", "extraPhotoCents"],
    ],
    [
      { referral: { discountPercent: 10.5 } },
      "invalid_percent",
      ["referral", "discountPercent"],
    ],
    [
      { referral: { discountPercent: -10 } },
      "invalid_percent",
      ["referral", "discountPercent"],
    ],
    [
      { service: { priceCents: 1000, photoCount: 15 } },
      "price_below_deposit",
      ["service", "priceCents"],
    ],
    [
      {
        service: { priceCents: Number.MAX_SAFE_INTEGER, photoCount: 0 },
        referral: { discountPercent: 0 },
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
