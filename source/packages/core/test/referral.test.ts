import { describe, expect, it } from "vitest";
import type { Booking, Referrer } from "../src/entities";
import {
  computeAmountOwed,
  computeReferralShare,
  resolveReferralCode,
  validatePayoutAmount,
  validateReferralCode,
} from "../src/referral";

function referrer(id: string, code: string, active = true): Referrer {
  return { id, name: "Name", contact: "c", code, sharePercent: 15, active };
}

const referrers = [
  referrer("r1", "GROOMER-10"),
  referrer("r2", "vet-clinic"),
  referrer("r3", "OLD-CODE", false),
];
const settings = { referralDiscountPercent: 10 };

describe("referral codes", () => {
  it.each([
    ["new-code", undefined, { ok: true, value: "NEW-CODE" }],
    ["ABC", undefined, { ok: true, value: "ABC" }],
    ["A".repeat(20), undefined, { ok: true, value: "A".repeat(20) }],
    [" groomer-10 ", "r1", { ok: true, value: "GROOMER-10" }],
    ["AB", undefined, "referral_code_invalid"],
    ["A".repeat(21), undefined, "referral_code_invalid"],
    ["GROOMER 10", undefined, "referral_code_invalid"],
    ["GROOMER_10", undefined, "referral_code_invalid"],
    [42, undefined, "referral_code_invalid"],
    ["Groomer-10", undefined, "referral_code_duplicate"],
    [" VET-CLINIC ", "r1", "referral_code_duplicate"],
    ["old-code", undefined, "referral_code_duplicate"],
  ] as const)("F-04 AC-013 checks code %j (own id %s)", (code, ownId, want) => {
    const result = validateReferralCode(code, referrers, ownId);
    expect(result).toEqual(
      typeof want === "string"
        ? { ok: false, error: { code: want, path: ["code"] } }
        : want,
    );
  });

  it.each([" groomer-10 ", "GROOMER-10", "Groomer-10"])(
    "F-04 AC-014 resolves %j to the referrer and the current rate",
    (code) => {
      expect(resolveReferralCode(code, referrers, settings)).toEqual({
        ok: true,
        value: {
          referrer: referrers[0],
          referral: { referrerId: "r1", discountPercent: 10 },
        },
      });
    },
  );

  it.each(["UNKNOWN", "old-code", "AB"])(
    "F-04 AC-014 rejects %j as referral_code_invalid without the code",
    (code) => {
      const result = resolveReferralCode(code, referrers, settings);
      expect(result).toEqual({
        ok: false,
        error: { code: "referral_code_invalid", path: ["referralCode"] },
      });
      expect(JSON.stringify(result)).not.toContain(code);
    },
  );

  it.each([undefined, "", "   "])(
    "F-04 AC-014 no code %j, no discount",
    (code) => {
      expect(resolveReferralCode(code, referrers, settings)).toEqual({
        ok: true,
        value: undefined,
      });
    },
  );
});

describe("referral shares", () => {
  const referral = { referrerId: "r1", discountPercent: 10 };
  const share = (
    status: Booking["status"],
    balancePaid: boolean,
    priceCents = 17500,
    sharePercent = 15,
    bookingReferral: Booking["referral"] | null = referral,
  ) =>
    computeReferralShare({
      booking: {
        status,
        ...(bookingReferral ? { referral: bookingReferral } : {}),
      },
      servicePriceCents: priceCents,
      referrer: { id: "r1", sharePercent },
      balancePaid,
    });

  it.each([
    // 17500 − 1750 = 15750; 15 % = 2362.5 → 2363
    [17500, 15, 2363],
    [20000, 10, 1800],
    [10000, 0, 0],
    // 1995 − 200 = 1795; 10 % = 179.5 → 180
    [1995, 10, 180],
  ])("F-04 AC-015 price %i at share %i%% earns %i", (price, percent, want) => {
    expect(share("delivered", true, price, percent)).toEqual({
      ok: true,
      value: want,
    });
  });

  const other = { referrerId: "r2", discountPercent: 10 };
  it.each([
    ["declined", false, referral],
    ["cancelled_by_client", false, referral],
    ["cancelled_by_studio", true, referral],
    ["expired", false, referral],
    ["confirmed", false, referral],
    ["delivered", true, null],
    ["delivered", true, other],
  ] as const)(
    "F-04 AC-015 %s, balance paid %s, referral %o earns nothing",
    (status, paid, ref) => {
      expect(share(status, paid, 17500, 15, ref)).toEqual({
        ok: true,
        value: 0,
      });
    },
  );

  it.each([
    [17500.5, 15, "invalid_amount", ["servicePriceCents"]],
    [17500, 101, "invalid_percent", ["referrer", "sharePercent"]],
  ])(
    "F-04 AC-015 rejects price %s at share %s",
    (price, percent, code, path) => {
      expect(share("delivered", true, price, percent)).toEqual({
        ok: false,
        error: { code, path },
      });
    },
  );
});

describe("amount owed and payouts", () => {
  const shares = [
    { referrerId: "r1", amountCents: 2363 },
    { referrerId: "r2", amountCents: 9999 },
    { referrerId: "r1", amountCents: 1800 },
  ];
  const payouts = [
    { referrerId: "r1", amountCents: 2000 },
    { referrerId: "r2", amountCents: 500 },
  ];

  it.each([
    ["r1", 2163],
    ["r2", 9499],
    ["r9", 0],
  ])("F-04 AC-016 owed to %s is %i", (id, want) => {
    expect(computeAmountOwed(id, shares, payouts)).toEqual({
      ok: true,
      value: want,
    });
  });

  it("F-04 AC-016 rejects a share that is not whole cents", () => {
    expect(
      computeAmountOwed(
        "r1",
        [...shares, { referrerId: "r1", amountCents: 1.5 }],
        [],
      ),
    ).toEqual({
      ok: false,
      error: { code: "invalid_amount", path: ["shares", 3, "amountCents"] },
    });
  });

  it.each([
    [1, 2163, 1],
    [2163, 2163, 2163],
    [2164, 2163, "payout_exceeds_owed"],
    [0, 2163, "invalid_amount"],
    [-100, 2163, "invalid_amount"],
    [10.5, 2163, "invalid_amount"],
    ["100", 2163, "invalid_amount"],
    [1, -5, "payout_exceeds_owed"],
  ] as const)("F-04 AC-016 payout %j against %i owed", (amount, owed, want) => {
    expect(validatePayoutAmount(amount, owed)).toEqual(
      typeof want === "string"
        ? { ok: false, error: { code: want, path: ["amountCents"] } }
        : { ok: true, value: want },
    );
  });

  it("F-04 AC-016 rejects an owed amount that is not a whole number", () => {
    expect(validatePayoutAmount(1, Number.NaN)).toEqual({
      ok: false,
      error: { code: "invalid_amount", path: ["owedCents"] },
    });
  });

  it("F-04 AC-016 rejects a payout that is not whole cents", () => {
    expect(
      computeAmountOwed("r1", shares, [{ referrerId: "r1", amountCents: -1 }]),
    ).toEqual({
      ok: false,
      error: { code: "invalid_amount", path: ["payouts", 0, "amountCents"] },
    });
  });
});
