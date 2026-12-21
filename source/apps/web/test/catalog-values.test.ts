// @vitest-environment node
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  type PricingSettings,
  type Service,
} from "@wcs/core";
import { afterEach, describe, expect, it } from "vitest";
import { VALUE_FIELDS } from "../site/value-fields";
import { catalogValues, sessionMinutesList } from "../site/catalog-values";
import { formatUsd } from "../site/format";
import {
  launchStudio,
  setCatalogContent,
  setLaunchContent,
} from "./content-helpers";

afterEach(async () => {
  await setLaunchContent();
});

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
    id: `session-${String(sessionMinutes)}`,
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
    await setCatalogContent({
      services: [service(20), service(120, false), service(60)],
    });
    const values = await catalogValues("es");
    expect(values.sessionMinutes).toBe("20 o 60");
  });
});

describe("catalogValues", () => {
  it("F-06 AC-014 fills every value field from the launch settings", async () => {
    const values = await catalogValues("en");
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
      email: launchStudio.email,
      phone: launchStudio.phone,
      instagram: "",
    });
  });

  it("F-07 AC-015 F-06 AC-014 other catalog values and studio settings give their own values and no launch value", async () => {
    const launch = await catalogValues("en");
    await setCatalogContent({
      services: OTHER_SERVICES,
      pricing: OTHER_SETTINGS,
      studio: {
        ...launchStudio,
        email: "hello@example.com",
        phone: "+1 847 555 0100",
        instagramHandle: "wildcanine",
        serviceArea: { ...launchStudio.serviceArea, radiusMiles: 25 },
      },
    });
    const values = await catalogValues("en");
    expect(values).toEqual({
      deposit: "$35.50",
      extraPhoto: "$12.75",
      deliveryDays: "10",
      galleryDays: "45",
      restoringFee: "$40",
      referralPercent: "15",
      sessionMinutes: "30 or 90",
      radiusMiles: "25",
      email: "hello@example.com",
      phone: "+1 847 555 0100",
      instagram: "@wildcanine",
    });
    for (const field of VALUE_FIELDS) {
      expect(values[field]).not.toBe(launch[field]);
    }
  });
});
