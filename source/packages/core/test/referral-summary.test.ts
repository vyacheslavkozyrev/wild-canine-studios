import { describe, expect, it } from "vitest";
import {
  referredBookingLine,
  summarizeReferrer,
  type BookingStatus,
} from "../src/index";

const r1 = { id: "r1" };
const share = (referrerId: string, amountCents: number) => ({
  referrerId,
  amountCents,
});

describe("F-13 AC-009 referrer summary", () => {
  it.each([
    [[], [], { earnedCents: 0, paidCents: 0, owedCents: 0 }],
    [
      [share("r1", 1000), share("r1", 550), share("r2", 9999)],
      [share("r1", 500), share("r2", 100)],
      { earnedCents: 1550, paidCents: 500, owedCents: 1050 },
    ],
    [
      [share("r1", 1000)],
      [share("r1", 1000)],
      { earnedCents: 1000, paidCents: 1000, owedCents: 0 },
    ],
  ])("sums earned, paid and owed %#", (shares, payouts, expected) => {
    expect(summarizeReferrer(r1, shares, payouts)).toEqual({
      ok: true,
      value: expected,
    });
  });

  it.each([
    [[share("r1", 1.5)], []],
    [[], [share("r1", -1)]],
  ])("F-13 AC-009 passes invalid_amount through %#", (shares, payouts) => {
    const result = summarizeReferrer(r1, shares, payouts);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("invalid_amount");
  });
});

describe("F-13 AC-010 referred booking line", () => {
  it("shows the share amount when one is recorded", () => {
    expect(
      referredBookingLine({ status: "delivered" }, share("r1", 1275)),
    ).toEqual({ kind: "earned", amountCents: 1275 });
  });

  it.each<[BookingStatus, string]>([
    ["requested", "not_earned_yet"],
    ["confirmed", "not_earned_yet"],
    ["delivered", "not_earned_yet"],
    ["declined", "no_share"],
    ["cancelled_by_client", "no_share"],
    ["cancelled_by_studio", "no_share"],
    ["expired", "no_share"],
  ])("without a share, %s is %s", (status, kind) => {
    expect(referredBookingLine({ status }, undefined)).toEqual({ kind });
  });
});
