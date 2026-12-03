import { describe, expect, it } from "vitest";
import type { Service } from "../src/entities";
import { DEFAULT_PRICING_SETTINGS } from "../src/pricing";
import {
  LAUNCH_SERVICES,
  checkServiceRequest,
  validateService,
} from "../src/services";

const [holiday, gotcha, standard] = LAUNCH_SERVICES as [
  Service,
  Service,
  Service,
];
const settings = DEFAULT_PRICING_SETTINGS;

describe("launch services", () => {
  it.each([
    ["Holiday mini", holiday, 20, 5, 10000, "holiday"],
    ["Gotcha Day", gotcha, 45, 10, 17500, "any_date"],
    ["Standard", standard, 60, 15, 20000, "any_date"],
  ])(
    "F-04 AC-005 %s has its launch length, photos, price and dates",
    (name, service, minutes, photos, cents, availability) => {
      expect(service).toMatchObject({
        name: { en: name },
        sessionMinutes: minutes,
        photoCount: photos,
        priceCents: cents,
        availability,
        active: true,
      });
      expect(validateService(service, settings)).toEqual({
        ok: true,
        value: service,
      });
    },
  );
});

describe("validateService", () => {
  it.each([
    [{ name: { ...standard.name, es: "  " } }, "invalid_text", ["name", "es"]],
    [
      { description: { ...standard.description, en: "" } },
      "invalid_text",
      ["description", "en"],
    ],
    [{ id: " " }, "invalid_text", ["id"]],
    [{ sessionMinutes: 0 }, "invalid_count", ["sessionMinutes"]],
    [{ photoCount: 2.5 }, "invalid_count", ["photoCount"]],
    [{ priceCents: 0 }, "invalid_amount", ["priceCents"]],
    [{ priceCents: 199.99 }, "invalid_amount", ["priceCents"]],
    [{ availability: "weekends" }, "invalid_input", ["availability"]],
    [{ active: "yes" }, "invalid_input", ["active"]],
    [{ priceCents: 2221 }, "price_below_deposit", ["priceCents"]],
  ])("F-04 AC-006 rejects %j with %s", (change, code, path) => {
    expect(validateService({ ...standard, ...change }, settings)).toEqual({
      ok: false,
      error: { code, path },
    });
  });

  it("F-04 AC-006 accepts a price whose discounted price equals the deposit", () => {
    // 2222 less 10 % (222) is 2000; 2221 less 222 is 1999 (rejected above).
    expect(
      validateService({ ...standard, priceCents: 2222 }, settings).ok,
    ).toBe(true);
    expect(
      validateService(
        { ...standard, priceCents: 2000 },
        {
          ...settings,
          referralDiscountPercent: 0,
        },
      ).ok,
    ).toBe(true);
  });
});

describe("checkServiceRequest", () => {
  const slot = { holidayDateId: "hd-1", startTime: "10:00" };
  const times = [new Date("2027-01-10T16:00:00Z")];

  it.each([
    [holiday, { preferredTimes: [], holidaySlot: slot }],
    [standard, { preferredTimes: times }],
  ])("F-04 AC-007 accepts the right date choice for %#", (service, choice) => {
    expect(checkServiceRequest(service, choice)).toEqual({
      ok: true,
      value: service,
    });
  });

  it.each([
    [
      { ...standard, active: false },
      { preferredTimes: times },
      "service_inactive",
      "serviceId",
    ],
    [holiday, { preferredTimes: [] }, "holiday_slot_required", "holidaySlot"],
    [
      holiday,
      { preferredTimes: times, holidaySlot: slot },
      "preferred_times_not_allowed",
      "preferredTimes",
    ],
    [
      gotcha,
      { preferredTimes: [] },
      "preferred_times_required",
      "preferredTimes",
    ],
    [
      gotcha,
      { preferredTimes: times, holidaySlot: slot },
      "holiday_slot_not_allowed",
      "holidaySlot",
    ],
  ])("F-04 AC-007 rejects case %# with %s", (service, choice, code, field) => {
    expect(checkServiceRequest(service, choice)).toEqual({
      ok: false,
      error: { code, path: [field] },
    });
  });
});
