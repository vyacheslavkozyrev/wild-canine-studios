import { describe, expect, it } from "vitest";
import { computeOrderTotals } from "../src/order-total";
import { orderLines } from "../src/order-lines";

const terms = {
  priceCents: 20000,
  photoCount: 15,
  extraPhotoCents: 1000,
  referralDiscountPercent: 10,
};

function lines(referred: boolean, selected: number, deposit = 2000) {
  const totals = computeOrderTotals({
    terms,
    referred,
    selectedPhotoCount: selected,
    depositPaidCents: deposit,
  });
  if (!totals.ok) throw new Error("no totals");
  return orderLines(terms, totals.value, referred, selected);
}

describe("order lines", () => {
  it("F-19 AC-009 AC-010 lists every line for a referred booking with extras", () => {
    expect(lines(true, 18)).toEqual({
      ok: true,
      value: [
        { kind: "service", cents: 20000 },
        { kind: "discount", cents: 2000, percent: 10 },
        { kind: "extras", cents: 3000, count: 3, unitCents: 1000 },
        { kind: "deposit", cents: 2000 },
        { kind: "balance", cents: 19000 },
      ],
    });
  });

  it("F-19 AC-010 has no discount line without a referral and no extras line without extras", () => {
    const result = lines(false, 15);
    expect(result).toEqual({
      ok: true,
      value: [
        { kind: "service", cents: 20000 },
        { kind: "deposit", cents: 2000 },
        { kind: "balance", cents: 18000 },
      ],
    });
  });

  it("F-19 AC-011 credits the deposit actually paid", () => {
    const result = lines(false, 15, 3500);
    expect(result.ok && result.value).toContainEqual({
      kind: "deposit",
      cents: 3500,
    });
  });

  it("F-19 AC-014 uses the terms given, not any live price", () => {
    const result = lines(false, 16);
    expect(result.ok && result.value).toContainEqual({
      kind: "extras",
      cents: 1000,
      count: 1,
      unitCents: 1000,
    });
  });

  it("F-19 AC-043 rejects amounts that are not whole cents", () => {
    const result = orderLines(
      terms,
      {
        serviceCents: 1.5,
        referralDiscountCents: 0,
        depositCreditedCents: 0,
        extrasCents: 0,
        balanceCents: 0,
      },
      false,
      15,
    );
    expect(result.ok).toBe(false);
  });

  it("F-19 AC-014 follows the booking's own terms when they differ from another price", () => {
    const own = { ...terms, extraPhotoCents: 2500, photoCount: 10 };
    const totals = computeOrderTotals({
      terms: own,
      referred: false,
      selectedPhotoCount: 12,
      depositPaidCents: 2000,
    });
    if (!totals.ok) throw new Error("no totals");
    const result = orderLines(own, totals.value, false, 12);
    expect(result.ok && result.value).toContainEqual({
      kind: "extras",
      cents: 5000,
      count: 2,
      unitCents: 2500,
    });
  });

  it("F-19 AC-043 rejects a selected count that is not whole", () => {
    const totals = computeOrderTotals({
      terms,
      referred: false,
      selectedPhotoCount: 15,
      depositPaidCents: 2000,
    });
    if (!totals.ok) throw new Error("no totals");
    expect(orderLines(terms, totals.value, false, -1).ok).toBe(false);
  });
});
