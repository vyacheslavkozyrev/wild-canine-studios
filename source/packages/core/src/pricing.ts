import { z } from "zod";
import type { PricingSettings } from "./entities";
import { isWholeCents, isWholePercent } from "./money";
import type { Result } from "./result";
import { isPositiveWhole, parseWith } from "./validate";

/** The launch prices and periods (architecture.md §3). */
export const DEFAULT_PRICING_SETTINGS: PricingSettings = {
  depositCents: 2000,
  extraPhotoCents: 1000,
  referralDiscountPercent: 10,
  restoringFeeCents: 2000,
  deliveryDays: 7,
  galleryWindowDays: 60,
  storageDays: 365,
  depositWaitHours: 48,
  reopenDays: 14,
};

const cents = z.custom<number>(isWholeCents, "invalid_amount");
const days = z.custom<number>(isPositiveWhole, "invalid_days");

export const pricingSettingsSchema = z.object({
  depositCents: cents,
  extraPhotoCents: cents,
  referralDiscountPercent: z.custom<number>(isWholePercent, "invalid_percent"),
  restoringFeeCents: cents,
  deliveryDays: days,
  galleryWindowDays: days,
  storageDays: days,
  depositWaitHours: z.custom<number>(isPositiveWhole, "invalid_hours"),
  reopenDays: days,
});

export function validatePricingSettings(
  input: unknown,
): Result<PricingSettings> {
  return parseWith(pricingSettingsSchema, input);
}
