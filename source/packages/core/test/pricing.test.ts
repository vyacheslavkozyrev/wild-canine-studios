import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  validatePricingSettings,
} from "../src/pricing";

describe("pricing settings", () => {
  it("F-04 AC-003 has the launch defaults", () => {
    expect(DEFAULT_PRICING_SETTINGS).toEqual({
      depositCents: 2000,
      extraPhotoCents: 1000,
      referralDiscountPercent: 10,
      restoringFeeCents: 2000,
      deliveryDays: 7,
      galleryWindowDays: 60,
      storageDays: 365,
      depositWaitHours: 48,
      reopenDays: 14,
    });
  });

  it("F-04 AC-004 accepts the defaults and edge values", () => {
    const edge = {
      ...DEFAULT_PRICING_SETTINGS,
      depositCents: 0,
      referralDiscountPercent: 100,
      reopenDays: 1,
    };
    expect(validatePricingSettings(DEFAULT_PRICING_SETTINGS)).toEqual({
      ok: true,
      value: DEFAULT_PRICING_SETTINGS,
    });
    expect(validatePricingSettings(edge)).toEqual({ ok: true, value: edge });
  });

  it.each([
    ["depositCents", -1, "invalid_amount"],
    ["extraPhotoCents", 9.5, "invalid_amount"],
    ["restoringFeeCents", "2000", "invalid_amount"],
    ["depositCents", undefined, "invalid_amount"],
    ["referralDiscountPercent", 101, "invalid_percent"],
    ["referralDiscountPercent", -1, "invalid_percent"],
    ["referralDiscountPercent", 7.5, "invalid_percent"],
    ["deliveryDays", 0, "invalid_days"],
    ["galleryWindowDays", -60, "invalid_days"],
    ["storageDays", 365.5, "invalid_days"],
    ["depositWaitHours", Number.NaN, "invalid_hours"],
    ["reopenDays", null, "invalid_days"],
  ])("F-04 AC-004 rejects %s = %s with %s", (field, value, code) => {
    expect(
      validatePricingSettings({ ...DEFAULT_PRICING_SETTINGS, [field]: value }),
    ).toEqual({ ok: false, error: { code, path: [field] } });
  });

  it("F-04 AC-004 rejects input that is not an object", () => {
    expect(validatePricingSettings("settings")).toEqual({
      ok: false,
      error: { code: "invalid_input", path: [] },
    });
  });
});
