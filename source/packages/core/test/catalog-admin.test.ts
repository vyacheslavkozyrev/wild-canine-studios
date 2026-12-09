import { describe, expect, it } from "vitest";
import type { PricingSettings, Service } from "../src/index";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  MINIMUM_AMOUNT_CENTS,
  checkCatalog,
  parseDollars,
  priceAfterReferralDiscount,
  reorderServices,
  serviceIdFromName,
} from "../src/index";

const [holiday, gotcha, standard] = LAUNCH_SERVICES as [
  Service,
  Service,
  Service,
];
const settings = DEFAULT_PRICING_SETTINGS;
const fail = (code: string, path?: (string | number)[]) => ({
  ok: false,
  error: path === undefined ? { code } : { code, path },
});

describe("F-13 AC-018 parseDollars with a lower minimum", () => {
  it("accepts one cent and refuses zero when the minimum is one cent", () => {
    expect(parseDollars("0.01", ["a"], 1)).toEqual({ ok: true, value: 1 });
    expect(parseDollars("0", ["a"], 1)).toEqual(fail("below_minimum", ["a"]));
  });

  it("keeps the $1.00 minimum by default", () => {
    expect(parseDollars("0.01")).toEqual(fail("below_minimum"));
  });
});

describe("F-11 parseDollars", () => {
  it.each([
    ["175", 17500],
    ["175.5", 17550],
    ["175.00", 17500],
    ["1", 100],
    ["1.00", 100],
    ["20.05", 2005],
    ["0175", 17500],
    [" 20 ", 2000],
  ])("F-11 AC-021 turns %j into %i cents", (text, cents) => {
    expect(parseDollars(text)).toEqual({ ok: true, value: cents });
  });

  it.each([
    ["0.99", "below_minimum"],
    ["0", "below_minimum"],
    ["0.5", "below_minimum"],
    ["1.234", "invalid_amount"],
    ["-5", "invalid_amount"],
    ["+5", "invalid_amount"],
    ["$5", "invalid_amount"],
    ["5,00", "invalid_amount"],
    ["1,000", "invalid_amount"],
    [" ", "invalid_amount"],
    ["", "invalid_amount"],
    ["abc", "invalid_amount"],
    ["5a", "invalid_amount"],
    ["5.", "invalid_amount"],
    [".5", "invalid_amount"],
    ["1e3", "invalid_amount"],
    ["5 00", "invalid_amount"],
    ["99999999999999999999", "invalid_amount"],
  ])("F-11 AC-021 refuses %j with %s", (text, code) => {
    expect(parseDollars(text)).toEqual(fail(code));
  });

  it("F-11 AC-021 the minimum is $1.00", () => {
    expect(MINIMUM_AMOUNT_CENTS).toBe(100);
  });

  it("F-11 AC-021 a refusal names the given path, never the value", () => {
    expect(parseDollars("$5", ["depositCents"])).toEqual(
      fail("invalid_amount", ["depositCents"]),
    );
    expect(parseDollars("0.99", ["priceCents"])).toEqual(
      fail("below_minimum", ["priceCents"]),
    );
  });
});

describe("F-11 priceAfterReferralDiscount", () => {
  it.each([
    ["Holiday mini at 10 %", 10000, 10, 9000],
    ["Gotcha Day at 10 %", 17500, 10, 15750],
    ["a price rounded half up", 1995, 10, 1795],
    ["no discount", 17500, 0, 17500],
    ["the whole price", 17500, 100, 0],
  ])("F-11 AC-019 %s", (_, cents, percent, after) => {
    expect(priceAfterReferralDiscount(cents, percent)).toEqual({
      ok: true,
      value: after,
    });
  });

  it.each([
    ["a fraction of a cent", 10.5, 10, "invalid_amount", ["priceCents"]],
    ["a negative price", -100, 10, "invalid_amount", ["priceCents"]],
    ["a percent above 100", 10000, 101, "invalid_percent", ["percent"]],
  ])("F-11 AC-019 refuses %s", (_, cents, percent, code, path) => {
    expect(
      priceAfterReferralDiscount(cents, percent, {
        cents: ["priceCents"],
        percent: ["percent"],
      }),
    ).toEqual(fail(code, path));
  });
});

describe("F-11 checkCatalog", () => {
  it("F-11 AC-021 accepts the launch catalog and settings", () => {
    expect(checkCatalog(LAUNCH_SERVICES, settings)).toEqual({
      ok: true,
      value: LAUNCH_SERVICES,
    });
  });

  it.each<[string, readonly Service[], PricingSettings, string]>([
    [
      "a deposit above the cheapest price after the discount",
      LAUNCH_SERVICES,
      { ...settings, depositCents: 9001 },
      "holiday-mini",
    ],
    [
      "a deposit above two services, naming the first in sort order, not in list order",
      [{ ...holiday, sortOrder: 2 }, { ...gotcha, sortOrder: 1 }, standard],
      { ...settings, depositCents: 15751 },
      "gotcha-day",
    ],
    [
      "an inactive service whose price is too low",
      [{ ...holiday, active: false, priceCents: 2000 }, gotcha, standard],
      settings,
      "holiday-mini",
    ],
    [
      "a larger discount",
      LAUNCH_SERVICES,
      { ...settings, depositCents: 5000, referralDiscountPercent: 60 },
      "holiday-mini",
    ],
  ])("F-11 AC-021 refuses %s", (_, services, pricing, id) => {
    expect(checkCatalog(services, pricing)).toEqual(
      fail("price_below_deposit", ["services", id, "priceCents"]),
    );
  });

  it.each<[string, number, number, number]>([
    ["the price after the discount equal to the deposit", 2222, 10, 2000],
    ["a price of exactly the deposit with no discount", 2000, 0, 2000],
  ])(
    "F-11 AC-021 accepts %s",
    (_, priceCents, referralDiscountPercent, depositCents) => {
      expect(
        checkCatalog([{ ...gotcha, priceCents }], {
          ...settings,
          referralDiscountPercent,
          depositCents,
        }).ok,
      ).toBe(true);
    },
  );

  it("F-11 AC-021 a price one cent too low is refused", () => {
    // 2222 less 10 % (222) is 2000; 2221 less 10 % (222) is 1999.
    expect(checkCatalog([{ ...gotcha, priceCents: 2221 }], settings)).toEqual(
      fail("price_below_deposit", ["services", "gotcha-day", "priceCents"]),
    );
  });

  it.each<[string, readonly Service[]]>([
    [
      "every service inactive",
      LAUNCH_SERVICES.map((service) => ({ ...service, active: false })),
    ],
    ["no service at all", []],
  ])("F-11 AC-021 refuses %s with last_active_service", (_, services) => {
    expect(checkCatalog(services, settings)).toEqual(
      fail("last_active_service", ["services"]),
    );
  });

  it("F-11 AC-021 one active service is enough", () => {
    const services = [
      { ...holiday, active: false },
      gotcha,
      { ...standard, active: false },
    ];
    expect(checkCatalog(services, settings).ok).toBe(true);
  });

  it("F-11 AC-021 the deposit check comes before the active check", () => {
    const services = [{ ...gotcha, active: false, priceCents: 100 }];
    expect(checkCatalog(services, settings)).toEqual(
      fail("price_below_deposit", ["services", "gotcha-day", "priceCents"]),
    );
  });

  it("F-11 AC-021 refuses an invalid discount percent", () => {
    expect(
      checkCatalog(LAUNCH_SERVICES, {
        ...settings,
        referralDiscountPercent: 101,
      }),
    ).toEqual(fail("invalid_percent", ["referralDiscountPercent"]));
  });
});

describe("F-11 serviceIdFromName", () => {
  it.each<[string, readonly string[], string]>([
    ["Puppy portrait", [], "puppy-portrait"],
    ["Día de playa!", [], "dia-de-playa"],
    ["Standard", ["standard"], "standard-2"],
    ["★★★", [], "service"],
    ["Standard", ["standard", "standard-2"], "standard-3"],
    ["Standard", ["standard", "standard-3"], "standard-2"],
    ["  Two   Pets & Me  ", [], "two-pets-me"],
    ["ÉTÉ 2027", [], "ete-2027"],
    ["Niño Ñandú", [], "nino-nandu"],
    ["", [], "service"],
    ["★", ["service"], "service-2"],
    ["Gotcha Day", ["holiday-mini", "standard"], "gotcha-day"],
    ["New", [], "new-2"],
    ["Order", [], "order-2"],
    ["ORDER!", ["order-2"], "order-3"],
    ["New year", [], "new-year"],
    ["Order of the day", [], "order-of-the-day"],
  ])("F-11 AC-013 %j with %j taken is %j", (name, taken, id) => {
    expect(serviceIdFromName(name, taken)).toBe(id);
  });

  it("F-11 AC-013 accepts the taken ids as a set", () => {
    expect(serviceIdFromName("Standard", new Set(["standard"]))).toBe(
      "standard-2",
    );
  });
});

describe("F-11 reorderServices", () => {
  const stored = ["holiday-mini", "gotcha-day", "standard"];

  it("F-11 AC-016 numbers the services 1, 2, 3 in the order given", () => {
    expect(
      reorderServices(stored, ["gotcha-day", "holiday-mini", "standard"]),
    ).toEqual({
      ok: true,
      value: [
        { id: "gotcha-day", sortOrder: 1 },
        { id: "holiday-mini", sortOrder: 2 },
        { id: "standard", sortOrder: 3 },
      ],
    });
  });

  it.each<[string, unknown]>([
    ["a missing id", ["gotcha-day", "holiday-mini"]],
    ["an extra id", [...stored, "puppy-portrait"]],
    ["an unknown id", ["gotcha-day", "holiday-mini", "puppy-portrait"]],
    ["a repeated id", ["gotcha-day", "gotcha-day", "standard"]],
    ["an empty list", []],
    ["a list that is not of text", [1, 2, 3]],
    ["no list", "gotcha-day,holiday-mini,standard"],
    ["nothing", undefined],
  ])("F-11 AC-016 refuses %s with invalid_order", (_, ids) => {
    expect(reorderServices(stored, ids)).toEqual(
      fail("invalid_order", ["ids"]),
    );
  });
});
