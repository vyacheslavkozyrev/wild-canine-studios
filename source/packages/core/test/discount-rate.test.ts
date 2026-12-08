import { describe, expect, it } from "vitest";
import { validateDiscountRate } from "../src/referral";

const services = [
  { id: "mini", priceCents: 4000, sortOrder: 2 },
  { id: "full", priceCents: 20000, sortOrder: 1 },
];
const settings = { depositCents: 2000 };

describe("F-13 AC-005 AC-021 validateDiscountRate", () => {
  it.each([0, 10, 25, 50])("accepts %i", (percent) => {
    expect(validateDiscountRate(percent, services, settings)).toEqual({
      ok: true,
      value: percent,
    });
  });

  it.each([-1, 51, 100, 10.5, Number.NaN, Infinity, "10", "", null, undefined])(
    "refuses %s as invalid_percent",
    (percent) => {
      expect(validateDiscountRate(percent, services, settings)).toEqual({
        ok: false,
        error: { code: "invalid_percent", path: ["referralDiscountPercent"] },
      });
    },
  );

  it("names the first service whose price after the discount is below the deposit", () => {
    // 4000 at 50% is 2000 (equal to the deposit: allowed); 40 at 50% is below.
    expect(validateDiscountRate(50, services, settings).ok).toBe(true);
    const low = [{ id: "tiny", priceCents: 3999, sortOrder: 0 }, ...services];
    expect(validateDiscountRate(50, low, settings)).toEqual({
      ok: false,
      error: {
        code: "price_below_deposit",
        path: ["services", "tiny", "priceCents"],
      },
    });
  });

  it("picks the first in sort order, not in list order", () => {
    const two = [
      { id: "b", priceCents: 2100, sortOrder: 2 },
      { id: "a", priceCents: 2100, sortOrder: 1 },
    ];
    const result = validateDiscountRate(10, two, settings);
    expect(result).toEqual({
      ok: false,
      error: {
        code: "price_below_deposit",
        path: ["services", "a", "priceCents"],
      },
    });
  });

  it("never carries the value", () => {
    expect(
      JSON.stringify(validateDiscountRate(77, services, settings)),
    ).not.toContain("77");
  });
});
