// @vitest-environment node
import { createCatalogMock } from "@wcs/server";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  SERVICE_AREA,
  STUDIO,
  type PricingSettings,
  type Service,
} from "@wcs/core";
import { describe, expect, it } from "vitest";
import { VALUE_FIELDS } from "../content/load";
import { catalogValues, sessionMinutesList } from "../site/catalog-values";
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

/** The launch services with other session lengths: 30, 90 and 30 minutes. */
const OTHER_SERVICES: readonly Service[] = LAUNCH_SERVICES.map(
  (service, index) => ({
    ...service,
    sessionMinutes: [30, 90, 30][index] ?? 30,
  }),
);

const launchService = LAUNCH_SERVICES[0];
if (launchService === undefined) throw new Error("No launch service");

describe("sessionMinutesList", () => {
  const service = (sessionMinutes: number, active = true): Service => ({
    ...launchService,
    sessionMinutes,
    active,
  });

  it.each([
    ["en", [60, 20, 45], "20, 45, or 60"],
    ["es", [60, 20, 45], "20, 45 o 60"],
    ["en", [45, 20, 45], "20 or 45"],
    ["es", [45, 20, 45], "20 o 45"],
    ["en", [60], "60"],
    ["en", [], ""],
  ])(
    "F-06 D5 lists in %s the session lengths %j once each, shortest first",
    (locale, minutes, shown) => {
      expect(
        sessionMinutesList(
          minutes.map((length) => service(length)),
          locale,
        ),
      ).toBe(shown);
    },
  );

  it("F-06 D5 lists only the lengths of the active services the catalog returns", async () => {
    const values = await catalogValues(
      "es",
      createCatalogMock([service(20), service(120, false), service(60)]),
    );
    expect(values.sessionMinutes).toBe("20 o 60");
  });
});

describe("catalogValues", () => {
  it("F-06 AC-014 fills every value field from the launch settings", async () => {
    const values = await catalogValues("en", createCatalogMock());
    expect(Object.keys(values).sort()).toEqual([...VALUE_FIELDS].sort());
    expect(values).toEqual({
      deposit: "$20",
      extraPhoto: "$10",
      deliveryDays: "7",
      galleryDays: "60",
      restoringFee: "$20",
      referralPercent: "10",
      sessionMinutes: "20, 45, or 60",
      radiusMiles: "30",
      email: STUDIO.email,
    });
  });

  it("F-06 AC-014 a catalog with other settings gives its own values and no launch value", async () => {
    const launch = await catalogValues("en", createCatalogMock());
    const values = await catalogValues(
      "en",
      createCatalogMock(OTHER_SERVICES, OTHER_SETTINGS),
      STUDIO,
      { ...SERVICE_AREA, radiusMiles: 25 },
    );
    expect(values).toEqual({
      deposit: "$35.50",
      extraPhoto: "$12.75",
      deliveryDays: "10",
      galleryDays: "45",
      restoringFee: "$40",
      referralPercent: "15",
      sessionMinutes: "30 or 90",
      radiusMiles: "25",
      email: STUDIO.email,
    });
    for (const field of VALUE_FIELDS) {
      if (field !== "email") {
        expect(values[field]).not.toBe(launch[field]);
      }
    }
  });

  it("F-06 AC-014 takes the email from the studio settings", async () => {
    const values = await catalogValues("en", createCatalogMock(), {
      ...STUDIO,
      email: "hello@example.com",
    });
    expect(values.email).toBe("hello@example.com");
  });
});
