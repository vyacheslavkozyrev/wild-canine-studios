// @vitest-environment node
import { createCatalogMock } from "@wcs/server";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  STUDIO,
  type PricingSettings,
} from "@wcs/core";
import { describe, expect, it } from "vitest";
import { VALUE_FIELDS } from "../content/load";
import { catalogValues } from "../site/catalog-values";
import { formatUsd } from "../site/format";

describe("formatUsd", () => {
  it.each([
    [0, "$0"],
    [5, "$0.05"],
    [50, "$0.50"],
    [1000, "$10"],
    [1250, "$12.50"],
    [2000, "$20"],
    [10000, "$100"],
    [17500, "$175"],
    [17599, "$175.99"],
    [100000, "$1,000"],
    [123456789, "$1,234,567.89"],
  ])("F-06 AC-012 shows %i cents as %s", (cents, shown) => {
    expect(formatUsd(cents)).toBe(shown);
  });

  it.each([[-100], [12.5], [Number.NaN], [Number.POSITIVE_INFINITY]])(
    "F-06 AC-012 refuses %s, which is not a whole number of cents",
    (cents) => {
      expect(() => formatUsd(cents)).toThrow(/not a whole number of cents/);
    },
  );
});

const OTHER_SETTINGS: PricingSettings = {
  ...DEFAULT_PRICING_SETTINGS,
  depositCents: 3550,
  extraPhotoCents: 1275,
  referralDiscountPercent: 15,
  restoringFeeCents: 4000,
  deliveryDays: 10,
  galleryWindowDays: 45,
};

describe("catalogValues", () => {
  it("F-06 AC-014 fills every value field from the launch settings", async () => {
    const values = await catalogValues(createCatalogMock());
    expect(Object.keys(values).sort()).toEqual([...VALUE_FIELDS].sort());
    expect(values).toEqual({
      deposit: "$20",
      extraPhoto: "$10",
      deliveryDays: "7",
      galleryDays: "60",
      restoringFee: "$20",
      referralPercent: "10",
      email: STUDIO.email,
    });
  });

  it("F-06 AC-014 a catalog with other settings gives its own values and no launch value", async () => {
    const launch = await catalogValues(createCatalogMock());
    const values = await catalogValues(
      createCatalogMock(LAUNCH_SERVICES, OTHER_SETTINGS),
    );
    expect(values).toEqual({
      deposit: "$35.50",
      extraPhoto: "$12.75",
      deliveryDays: "10",
      galleryDays: "45",
      restoringFee: "$40",
      referralPercent: "15",
      email: STUDIO.email,
    });
    for (const field of VALUE_FIELDS) {
      if (field !== "email") {
        expect(values[field]).not.toBe(launch[field]);
      }
    }
  });

  it("F-06 AC-014 takes the email from the studio settings", async () => {
    const values = await catalogValues(createCatalogMock(), {
      ...STUDIO,
      email: "hello@example.com",
    });
    expect(values.email).toBe("hello@example.com");
  });
});
