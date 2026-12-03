import { describe, expect, it } from "vitest";
import { isWholeCents, isWholePercent, percentOfCents } from "../src/money";

describe("percentOfCents", () => {
  it.each([
    [1995, 10, 200],
    [1994, 10, 199],
    [1995, 0, 0],
    [1995, 100, 1995],
    [0, 10, 0],
    [5, 10, 1],
    [4, 10, 0],
    [15, 10, 2],
    [20000, 10, 2000],
    [17999, 15, 2700],
    [900719925474099, 10, 90071992547410],
  ])(
    "F-04 AC-009 %i cents at %i %% rounds half up to %i",
    (cents, percent, expected) => {
      expect(percentOfCents(cents, percent)).toEqual({
        ok: true,
        value: expected,
      });
    },
  );

  it.each([[-1], [19.95], [Number.NaN], [Number.POSITIVE_INFINITY], [2 ** 53]])(
    "F-04 AC-009 rejects the amount %s with a code and no value",
    (cents) => {
      expect(percentOfCents(cents, 10, { cents: ["price"] })).toEqual({
        ok: false,
        error: { code: "invalid_amount", path: ["price"] },
      });
    },
  );

  it.each([[-1], [101], [7.5], [Number.NaN]])(
    "F-04 AC-009 rejects the percent %s",
    (percent) => {
      expect(percentOfCents(1995, percent)).toEqual({
        ok: false,
        error: { code: "invalid_percent" },
      });
    },
  );

  it("F-04 AC-009 rejects a product beyond exact integer range", () => {
    expect(percentOfCents(Number.MAX_SAFE_INTEGER, 100)).toEqual({
      ok: false,
      error: { code: "invalid_amount" },
    });
  });
});

describe("whole cents and percents", () => {
  it.each([
    [0, true],
    [20000, true],
    [-1, false],
    [0.5, false],
    ["100", false],
    [Number.NaN, false],
  ])("F-04 AC-009 isWholeCents(%s) is %s", (value, expected) => {
    expect(isWholeCents(value)).toBe(expected);
  });

  it.each([
    [0, true],
    [100, true],
    [101, false],
    [-1, false],
    [9.5, false],
  ])("F-04 AC-009 isWholePercent(%s) is %s", (value, expected) => {
    expect(isWholePercent(value)).toBe(expected);
  });
});
