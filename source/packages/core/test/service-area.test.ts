import { describe, expect, it } from "vitest";
import { SERVICE_AREA } from "../src/index";

describe("service area", () => {
  it("F-04 AC-046 is based in Buffalo Grove, IL with a 30-mile radius", () => {
    expect(SERVICE_AREA.baseCity).toBe("Buffalo Grove");
    expect(SERVICE_AREA.baseState).toBe("IL");
    expect(SERVICE_AREA.radiusMiles).toBe(30);
  });

  it("F-04 AC-046 charges no travel fee inside the area", () => {
    expect(SERVICE_AREA.travelFeeCents).toBe(0);
  });

  it.each([
    ["en", "miles", "no travel fee"],
    ["es", "millas", "sin costo de traslado"],
  ] as const)(
    "F-04 AC-046 states the area in %s with the base, radius and no fee",
    (lang, unit, noFee) => {
      const text = SERVICE_AREA.statement[lang];
      expect(text).toContain("Buffalo Grove, Illinois");
      expect(text).toContain(`${SERVICE_AREA.radiusMiles} ${unit}`);
      expect(text).toContain(noFee);
    },
  );

  it("F-04 AC-046 matches the policy wording in English", () => {
    expect(SERVICE_AREA.statement.en).toBe(
      "Sessions take place on location in Buffalo Grove, Illinois and nearby suburbs (up to 30 miles), at no travel fee.",
    );
  });

  const addressLike: readonly [string, RegExp][] = [
    ["house number before a street", /\b\d+\s+[A-Z][a-z]+/],
    [
      "street word",
      /\b(street|st\.|avenue|ave\.?|road|rd\.|drive|dr\.|lane|ln\.|court|ct\.|boulevard|blvd|calle|avenida)\b/i,
    ],
    ["unit or suite", /\b(suite|apt|unit|#\s*\d)/i],
    ["ZIP code", /\b\d{5}(-\d{4})?\b/],
  ];

  it.each(addressLike)(
    "F-04 AC-046 contains no street address (%s)",
    (_, pattern) => {
      const values = [
        SERVICE_AREA.baseCity,
        SERVICE_AREA.baseState,
        SERVICE_AREA.statement.en,
        SERVICE_AREA.statement.es,
      ];
      for (const value of values) expect(value).not.toMatch(pattern);
    },
  );

  it("F-04 AC-046 has no address field", () => {
    expect(Object.keys(SERVICE_AREA).sort()).toEqual([
      "baseCity",
      "baseState",
      "radiusMiles",
      "statement",
      "travelFeeCents",
    ]);
  });
});
