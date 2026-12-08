import { describe, expect, it } from "vitest";
import {
  validatePayoutDocument,
  validatePayoutInput,
  validateReferralShareDocument,
  validateReferrerDocument,
  validateReferrerInput,
} from "../src/referral-documents";

const referrer = {
  name: "Pat Groomer",
  contact: "pat@example.com",
  code: "groomer-10",
  sharePercent: 20,
  active: true,
};
const payout = { date: "2026-12-08", amountCents: 1500, note: "Check 101" };
const time = "2026-12-08T15:00:00.000Z";

function failure(result: { ok: boolean; error?: unknown }) {
  return result.ok ? null : result.error;
}

describe("F-13 AC-001 referrer input", () => {
  it("accepts a valid input", () => {
    const result = validateReferrerInput(referrer);
    expect(result.ok && result.value.name).toBe("Pat Groomer");
  });

  it.each([
    [{ name: "  " }, "required", ["name"]],
    [{ name: undefined }, "required", ["name"]],
    [{ contact: "" }, "required", ["contact"]],
    [{ code: "ab" }, "referral_code_invalid", ["code"]],
    [{ code: "has space" }, "referral_code_invalid", ["code"]],
    [{ code: 5 }, "required", ["code"]],
    [{ sharePercent: 101 }, "invalid_percent", ["sharePercent"]],
    [{ sharePercent: -1 }, "invalid_percent", ["sharePercent"]],
    [{ sharePercent: 12.5 }, "invalid_percent", ["sharePercent"]],
    [{ sharePercent: "20" }, "invalid_percent", ["sharePercent"]],
    [{ sharePercent: undefined }, "required", ["sharePercent"]],
    [{ active: "yes" }, "invalid_input", ["active"]],
  ])("rejects %j", (change, code, path) => {
    const result = validateReferrerInput({ ...referrer, ...change });
    expect(failure(result)).toEqual({ code, path });
  });

  it("never carries the value in the error", () => {
    const result = validateReferrerInput({ ...referrer, code: "a b c secret" });
    expect(JSON.stringify(result)).not.toContain("secret");
  });

  it("accepts the share edges 0 and 100", () => {
    expect(validateReferrerInput({ ...referrer, sharePercent: 0 }).ok).toBe(
      true,
    );
    expect(validateReferrerInput({ ...referrer, sharePercent: 100 }).ok).toBe(
      true,
    );
  });
});

describe("F-13 AC-001 payout input", () => {
  it("accepts a payout with and without a note", () => {
    expect(validatePayoutInput(payout).ok).toBe(true);
    const bare = validatePayoutInput({ date: payout.date, amountCents: 1 });
    expect(bare.ok && "note" in bare.value && bare.value.note).toBeFalsy();
  });

  it("treats a blank note as no note", () => {
    const result = validatePayoutInput({ ...payout, note: "   " });
    expect(result.ok && result.value.note).toBeUndefined();
  });

  it.each([
    [{ date: "2026-02-30" }, "invalid_date", ["date"]],
    [{ date: "12/08/2026" }, "invalid_date", ["date"]],
    [{ date: undefined }, "required", ["date"]],
    [{ amountCents: 0 }, "invalid_amount", ["amountCents"]],
    [{ amountCents: -5 }, "invalid_amount", ["amountCents"]],
    [{ amountCents: 10.5 }, "invalid_amount", ["amountCents"]],
    [{ amountCents: "15" }, "invalid_amount", ["amountCents"]],
    [{ amountCents: undefined }, "required", ["amountCents"]],
    [{ note: "x".repeat(501) }, "too_long", ["note"]],
  ])("rejects %j", (change, code, path) => {
    const result = validatePayoutInput({ ...payout, ...change });
    expect(failure(result)).toEqual({ code, path });
  });
});

describe("F-13 AC-001 stored documents", () => {
  const storedReferrer = {
    id: "r1",
    type: "referrer",
    ...referrer,
    code: "GROOMER-10",
    updatedAt: time,
  };
  const share = {
    id: "s1",
    type: "referralShare",
    referrerId: "r1",
    bookingId: "b1",
    amountCents: 0,
    earnedAt: time,
    updatedAt: time,
  };
  const storedPayout = {
    id: "p1",
    type: "payout",
    referrerId: "r1",
    amountCents: 1500,
    paidAt: "2026-12-08",
    updatedAt: time,
  };

  it("accepts valid documents", () => {
    expect(validateReferrerDocument(storedReferrer).ok).toBe(true);
    expect(validateReferralShareDocument(share).ok).toBe(true);
    expect(validatePayoutDocument(storedPayout).ok).toBe(true);
  });

  it.each([
    [
      "referrer",
      validateReferrerDocument,
      storedReferrer,
      { type: "payout" },
      "invalid_document_type",
      ["type"],
    ],
    [
      "referrer",
      validateReferrerDocument,
      storedReferrer,
      { updatedAt: "yesterday" },
      "invalid_time",
      ["updatedAt"],
    ],
    [
      "referrer",
      validateReferrerDocument,
      storedReferrer,
      { sharePercent: 120 },
      "invalid_percent",
      ["sharePercent"],
    ],
    [
      "share",
      validateReferralShareDocument,
      share,
      { amountCents: 1.5 },
      "invalid_amount",
      ["amountCents"],
    ],
    [
      "share",
      validateReferralShareDocument,
      share,
      { bookingId: undefined },
      "required",
      ["bookingId"],
    ],
    [
      "payout",
      validatePayoutDocument,
      storedPayout,
      { amountCents: 0 },
      "invalid_amount",
      ["amountCents"],
    ],
    [
      "payout",
      validatePayoutDocument,
      storedPayout,
      { paidAt: "nope" },
      "invalid_date",
      ["paidAt"],
    ],
  ])("%s rejects %j", (_name, validate, base, change, code, path) => {
    expect(failure(validate({ ...base, ...change }))).toEqual({ code, path });
  });
});
