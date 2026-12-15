import { describe, expect, it } from "vitest";
import { canPay, selectionCounts, selectionRequirement } from "../src/index.js";

describe("F-19 photo selection", () => {
  it.each([
    [10, 30, 10],
    [10, 10, 10],
    [10, 4, 4],
    [10, 0, 0],
  ])(
    "F-19 AC-012 requirement for %i included and %i ready is %i",
    (included, ready, expected) => {
      expect(selectionRequirement(included, ready)).toEqual({
        ok: true,
        value: expected,
      });
    },
  );

  it.each([
    [0, 10, false, 10],
    [7, 10, false, 3],
    [10, 10, true, 0],
    [25, 10, true, 0],
    [0, 0, true, 0],
  ])(
    "F-19 AC-012 canPay with %i selected of %i needed",
    (selected, needed, allowed, missing) => {
      expect(canPay(selected, needed)).toEqual({
        ok: true,
        value: { allowed, missing },
      });
    },
  );

  it.each([
    [10, 0, 0, 0],
    [10, 6, 6, 0],
    [10, 10, 10, 0],
    [10, 13, 10, 3],
  ])(
    "F-19 AC-007 counts for %i included with %i selected",
    (photoCount, selected, included, extras) => {
      expect(selectionCounts({ photoCount }, selected)).toEqual({
        ok: true,
        value: { included, extras },
      });
    },
  );

  it("F-19 AC-006 accepts any size up to the ready photos without a price", () => {
    expect(selectionRequirement(10, 50).ok).toBe(true);
    expect(selectionCounts({ photoCount: 10 }, 50)).toEqual({
      ok: true,
      value: { included: 10, extras: 40 },
    });
  });

  it.each([-1, 1.5, Number.NaN])(
    "F-19 AC-043 rejects the invalid count %s",
    (bad) => {
      expect(selectionRequirement(bad, 3).ok).toBe(false);
      expect(selectionRequirement(3, bad).ok).toBe(false);
      expect(canPay(bad, 3).ok).toBe(false);
      expect(canPay(3, bad).ok).toBe(false);
      expect(selectionCounts({ photoCount: bad }, 3).ok).toBe(false);
      expect(selectionCounts({ photoCount: 3 }, bad).ok).toBe(false);
    },
  );
});
