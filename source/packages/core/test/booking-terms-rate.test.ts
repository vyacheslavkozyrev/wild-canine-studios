import { describe, expect, it } from "vitest";
import type { Service } from "../src/index";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  bookingTerms,
} from "../src/index";

const service = LAUNCH_SERVICES[0] as Service;

describe("F-13 AC-022 booking terms keep the rate in force", () => {
  it.each([0, 10, 25, 50])(
    "copies a rate of %i percent and keeps it when the setting changes",
    (percent) => {
      const before = bookingTerms(service, {
        ...DEFAULT_PRICING_SETTINGS,
        referralDiscountPercent: percent,
      });
      expect(before.ok && before.value.referralDiscountPercent).toBe(percent);
      bookingTerms(service, {
        ...DEFAULT_PRICING_SETTINGS,
        referralDiscountPercent: 5,
      });
      expect(before.ok && before.value.referralDiscountPercent).toBe(percent);
    },
  );
});
