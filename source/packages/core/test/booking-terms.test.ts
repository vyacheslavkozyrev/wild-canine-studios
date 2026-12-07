import { afterEach, describe, expect, it, vi } from "vitest";
import type { BookingTerms, Service } from "../src/index";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  bookingTerms,
  bookingTermsSchema,
  computeOrderTotals,
  deliveryDueDate,
  depositDue,
  validateBookingTerms,
} from "../src/index";

const [holiday, gotcha, standard] = LAUNCH_SERVICES as [
  Service,
  Service,
  Service,
];
const settings = DEFAULT_PRICING_SETTINGS;
const fail = (code: string, path: (string | number)[]) => ({
  ok: false,
  error: { code, path },
});

const gotchaTerms: BookingTerms = {
  serviceId: "gotcha-day",
  name: { en: "Gotcha Day", es: "Día de adopción" },
  sessionMinutes: 45,
  photoCount: 10,
  priceCents: 17500,
  depositCents: 2000,
  extraPhotoCents: 1000,
  referralDiscountPercent: 10,
  deliveryDays: 7,
};

describe("F-11 booking terms", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("F-11 AC-001 builds the terms from the service and the pricing settings", () => {
    expect(bookingTerms(gotcha, settings)).toEqual({
      ok: true,
      value: gotchaTerms,
    });
  });

  it.each([
    ["Holiday mini", holiday, 20, 5, 10000],
    ["Standard", standard, 60, 15, 20000],
  ])(
    "F-11 AC-001 copies %s's length, photos and price with the settings",
    (en, service, minutes, photos, cents) => {
      expect(bookingTerms(service, settings)).toEqual({
        ok: true,
        value: {
          serviceId: service.id,
          name: service.name,
          sessionMinutes: minutes,
          photoCount: photos,
          priceCents: cents,
          depositCents: 2000,
          extraPhotoCents: 1000,
          referralDiscountPercent: 10,
          deliveryDays: 7,
        },
      });
      expect(service.name.en).toBe(en);
    },
  );

  it("F-11 AC-001 takes the settings in force, not the launch defaults", () => {
    const changed = {
      ...settings,
      depositCents: 3000,
      extraPhotoCents: 1500,
      referralDiscountPercent: 20,
      deliveryDays: 10,
    };
    expect(bookingTerms(gotcha, changed)).toEqual({
      ok: true,
      value: {
        ...gotchaTerms,
        depositCents: 3000,
        extraPhotoCents: 1500,
        referralDiscountPercent: 20,
        deliveryDays: 10,
      },
    });
  });

  it("F-11 AC-001 refuses an inactive service", () => {
    expect(bookingTerms({ ...gotcha, active: false }, settings)).toEqual(
      fail("service_inactive", ["serviceId"]),
    );
  });

  it.each([
    [
      "an empty English name",
      { name: { en: " ", es: "x" } },
      ["name", "en"],
      "invalid_text",
    ],
    [
      "zero minutes",
      { sessionMinutes: 0 },
      ["sessionMinutes"],
      "invalid_count",
    ],
    [
      "a fractional photo count",
      { photoCount: 2.5 },
      ["photoCount"],
      "invalid_count",
    ],
    [
      "a fractional price",
      { priceCents: 17500.5 },
      ["priceCents"],
      "invalid_amount",
    ],
    [
      "an unknown availability",
      { availability: "weekend" },
      ["availability"],
      "invalid_input",
    ],
  ])(
    "F-11 AC-001 refuses a service with %s, naming the field",
    (_, change, path, code) => {
      const service = { ...gotcha, ...change } as Service;
      expect(bookingTerms(service, settings)).toEqual(fail(code, path));
    },
  );

  it.each([
    [
      "a negative deposit",
      { depositCents: -1 },
      ["depositCents"],
      "invalid_amount",
    ],
    [
      "a fractional extra photo price",
      { extraPhotoCents: 9.99 },
      ["extraPhotoCents"],
      "invalid_amount",
    ],
    [
      "a discount over 100 %",
      { referralDiscountPercent: 101 },
      ["referralDiscountPercent"],
      "invalid_percent",
    ],
    [
      "zero delivery days",
      { deliveryDays: 0 },
      ["deliveryDays"],
      "invalid_days",
    ],
    [
      "a missing gallery window",
      { galleryWindowDays: undefined },
      ["galleryWindowDays"],
      "invalid_days",
    ],
  ])(
    "F-11 AC-001 refuses settings with %s, naming the field",
    (_, change, path, code) => {
      const invalid = { ...settings, ...change } as typeof settings;
      expect(bookingTerms(gotcha, invalid)).toEqual(fail(code, path));
    },
  );

  it("F-11 AC-001 reads no clock: the same inputs give the same terms at any time", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const first = bookingTerms(gotcha, settings);
    vi.setSystemTime(new Date("2030-06-30T12:00:00Z"));
    expect(bookingTerms(gotcha, settings)).toEqual(first);
  });

  it("F-11 AC-001 returns a copy: changing the service afterwards leaves the terms", () => {
    const service = { ...gotcha, name: { ...gotcha.name } };
    const result = bookingTerms(service, settings);
    (service.name as { en: string }).en = "Renamed";
    expect(result).toEqual({ ok: true, value: gotchaTerms });
  });
});

describe("F-11 booking terms schema", () => {
  it("F-11 AC-002 accepts the terms bookingTerms builds", () => {
    expect(validateBookingTerms(gotchaTerms)).toEqual({
      ok: true,
      value: gotchaTerms,
    });
    expect(bookingTermsSchema.safeParse(gotchaTerms).success).toBe(true);
  });

  it.each([
    [
      "a missing service id",
      { serviceId: undefined },
      ["serviceId"],
      "invalid_text",
    ],
    [
      "an empty Spanish name",
      { name: { en: "Gotcha Day", es: "" } },
      ["name", "es"],
      "invalid_text",
    ],
    [
      "fractional minutes",
      { sessionMinutes: 44.5 },
      ["sessionMinutes"],
      "invalid_count",
    ],
    ["zero photos", { photoCount: 0 }, ["photoCount"], "invalid_count"],
    [
      "a price in dollars",
      { priceCents: 175.5 },
      ["priceCents"],
      "invalid_amount",
    ],
    [
      "a negative deposit",
      { depositCents: -2000 },
      ["depositCents"],
      "invalid_amount",
    ],
    [
      "an extra photo price as text",
      { extraPhotoCents: "1000" },
      ["extraPhotoCents"],
      "invalid_amount",
    ],
    [
      "a negative discount",
      { referralDiscountPercent: -1 },
      ["referralDiscountPercent"],
      "invalid_percent",
    ],
    [
      "a discount over 100 %",
      { referralDiscountPercent: 101 },
      ["referralDiscountPercent"],
      "invalid_percent",
    ],
    [
      "fractional delivery days",
      { deliveryDays: 7.5 },
      ["deliveryDays"],
      "invalid_days",
    ],
    [
      "zero delivery days",
      { deliveryDays: 0 },
      ["deliveryDays"],
      "invalid_days",
    ],
  ])("F-11 AC-002 refuses terms with %s", (_, change, path, code) => {
    expect(validateBookingTerms({ ...gotchaTerms, ...change })).toEqual(
      fail(code, path),
    );
  });

  it.each([
    ["no discount", 0],
    ["the full discount", 100],
  ])("F-11 AC-002 accepts %s", (_, percent) => {
    const terms = { ...gotchaTerms, referralDiscountPercent: percent };
    expect(validateBookingTerms(terms)).toEqual({ ok: true, value: terms });
  });
});

describe("F-11 computing from the booking's terms", () => {
  const priced = bookingTerms(gotcha, settings);
  if (!priced.ok) throw new Error("no Gotcha Day terms");
  const booking = {
    agreedTime: new Date("2026-06-10T17:00:00Z"), // noon in Chicago
    terms: priced.value,
  };
  const compute = () => {
    const deposit = depositDue(booking.terms);
    const totals = computeOrderTotals({
      terms: booking.terms,
      referred: true,
      selectedPhotoCount: 12,
      depositPaidCents: deposit.ok ? deposit.value : 0,
    });
    return { totals, deposit, due: deliveryDueDate(booking) };
  };
  const expected = {
    totals: {
      ok: true,
      value: {
        serviceCents: 17500,
        referralDiscountCents: 1750,
        depositCreditedCents: 2000,
        extrasCents: 2000,
        balanceCents: 15750,
      },
    },
    deposit: { ok: true, value: 2000 },
    due: { ok: true, value: "2026-06-17" },
  };
  const later = {
    ...settings,
    depositCents: 3000,
    extraPhotoCents: 1500,
    referralDiscountPercent: 20,
    deliveryDays: 10,
  };
  const repriced = { ...gotcha, priceCents: 25000 };

  it.each([
    ["the catalog it was priced with", gotcha, settings],
    [
      "the catalog changed to $250.00, $30.00, $15.00, 20 % and 10 days",
      repriced,
      later,
    ],
    ["Gotcha Day made inactive", { ...repriced, active: false }, later],
  ])(
    "F-11 AC-003 gives the same totals, deposit and due date with %s",
    (_, service, current) => {
      expect(bookingTerms(service, current).ok).toBe(service.active);
      expect(compute()).toEqual(expected);
    },
  );

  it("F-11 AC-003 a booking priced under the changed catalog gets the new terms", () => {
    const changed = bookingTerms(repriced, later);
    if (!changed.ok) throw new Error("no changed terms");
    expect(depositDue(changed.value)).toEqual({ ok: true, value: 3000 });
    expect(deliveryDueDate({ ...booking, terms: changed.value })).toEqual({
      ok: true,
      value: "2026-06-20",
    });
    const totals = computeOrderTotals({
      terms: changed.value,
      referred: true,
      selectedPhotoCount: 12,
      depositPaidCents: 3000,
    });
    expect(totals.ok && totals.value).toMatchObject({
      serviceCents: 25000,
      referralDiscountCents: 5000,
      extrasCents: 3000,
      balanceCents: 20000,
    });
  });

  it.each([
    ["a negative deposit", -2000],
    ["a deposit in dollars", 20.5],
  ])("F-11 AC-003 depositDue refuses %s", (_, depositCents) => {
    expect(depositDue({ depositCents })).toEqual(
      fail("invalid_amount", ["terms", "depositCents"]),
    );
  });
});
