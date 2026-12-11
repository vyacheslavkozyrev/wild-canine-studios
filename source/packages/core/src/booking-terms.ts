import { z } from "zod";
import type {
  BookingTerms,
  Cents,
  PricingSettings,
  Service,
} from "./entities.js";
import { isWholeCents, isWholePercent } from "./money.js";
import { pricingSettingsSchema } from "./pricing.js";
import { err, ok, type Result } from "./result.js";
import { serviceSchema } from "./services.js";
import { isPositiveWhole, parseWith } from "./validate.js";

const text = z.custom<string>(
  (value) => typeof value === "string" && value.trim() !== "",
  "invalid_text",
);
const count = z.custom<number>(isPositiveWhole, "invalid_count");
const cents = z.custom<number>(isWholeCents, "invalid_amount");

/** The terms stored on a booking (architecture.md §3, decision 32). */
export const bookingTermsSchema = z.object({
  serviceId: text,
  name: z.object({ en: text, es: text }),
  sessionMinutes: count,
  photoCount: count,
  priceCents: cents,
  depositCents: cents,
  extraPhotoCents: cents,
  referralDiscountPercent: z.custom<number>(isWholePercent, "invalid_percent"),
  deliveryDays: z.custom<number>(isPositiveWhole, "invalid_days"),
});

/**
 * The terms of a booking requested now for `service` under `settings`
 * (F-11 D1). Refuses an inactive service and an invalid service or settings,
 * naming the field and its code, never the value.
 */
export function bookingTerms(
  service: Service,
  settings: PricingSettings,
): Result<BookingTerms> {
  const validService = parseWith(serviceSchema, service);
  if (!validService.ok) return validService;
  const validSettings = parseWith(pricingSettingsSchema, settings);
  if (!validSettings.ok) return validSettings;
  const s = validService.value;
  const p = validSettings.value;
  if (!s.active) return err("service_inactive", ["serviceId"]);
  return ok({
    serviceId: s.id,
    name: { en: s.name.en, es: s.name.es },
    sessionMinutes: s.sessionMinutes,
    photoCount: s.photoCount,
    priceCents: s.priceCents,
    depositCents: p.depositCents,
    extraPhotoCents: p.extraPhotoCents,
    referralDiscountPercent: p.referralDiscountPercent,
    deliveryDays: p.deliveryDays,
  });
}

/** Validates stored booking terms. */
export function validateBookingTerms(input: unknown): Result<BookingTerms> {
  return parseWith(bookingTermsSchema, input);
}

/**
 * The deposit a booking asks for: the amount in its terms, never the current
 * setting (F-11 D1).
 */
export function depositDue(
  terms: Pick<BookingTerms, "depositCents">,
): Result<Cents> {
  return isWholeCents(terms.depositCents)
    ? ok(terms.depositCents)
    : err("invalid_amount", ["terms", "depositCents"]);
}
