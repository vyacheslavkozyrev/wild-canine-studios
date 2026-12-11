import { z } from "zod";
import type { Booking, PricingSettings, Service } from "./entities.js";
import { percentOfCents } from "./money.js";
import { err, ok, type Result } from "./result.js";
import { isPositiveWhole, parseWith } from "./validate.js";

function localized(en: string, es: string) {
  return { en, es };
}

/** The services offered at launch (idea.md, services and prices). */
export const LAUNCH_SERVICES: readonly Service[] = [
  {
    id: "holiday-mini",
    name: localized("Holiday mini", "Mini sesión festiva"),
    description: localized(
      "20 minutes on one of the published holiday dates, 5 edited digital photos of your choice.",
      "20 minutos en una de las fechas festivas publicadas, 5 fotos digitales editadas a su elección.",
    ),
    sessionMinutes: 20,
    photoCount: 5,
    priceCents: 10000,
    availability: "holiday",
    sortOrder: 1,
    active: true,
  },
  {
    id: "gotcha-day",
    name: localized("Gotcha Day", "Día de adopción"),
    description: localized(
      "45 minutes celebrating an adoption anniversary, 10 edited digital photos of your choice.",
      "45 minutos para celebrar un aniversario de adopción, 10 fotos digitales editadas a su elección.",
    ),
    sessionMinutes: 45,
    photoCount: 10,
    priceCents: 17500,
    availability: "any_date",
    sortOrder: 2,
    active: true,
  },
  {
    id: "standard",
    name: localized("Standard", "Estándar"),
    description: localized(
      "60 minutes, 15 edited digital photos of your choice.",
      "60 minutos, 15 fotos digitales editadas a su elección.",
    ),
    sessionMinutes: 60,
    photoCount: 15,
    priceCents: 20000,
    availability: "any_date",
    sortOrder: 3,
    active: true,
  },
];

const text = z.custom<string>(
  (value) => typeof value === "string" && value.trim() !== "",
  "invalid_text",
);
const count = z.custom<number>(isPositiveWhole, "invalid_count");

export const serviceSchema = z.object({
  id: text,
  name: z.object({ en: text, es: text }),
  description: z.object({ en: text, es: text }),
  sessionMinutes: count,
  photoCount: count,
  priceCents: z.custom<number>(isPositiveWhole, "invalid_amount"),
  availability: z.enum(["holiday", "any_date"]),
  sortOrder: z.custom<number>(Number.isSafeInteger, "invalid_count"),
  active: z.boolean(),
});

/**
 * Validates a service against valid `settings`: its price less the referral
 * discount must cover the deposit, so a balance is never negative.
 */
export function validateService(
  input: unknown,
  settings: PricingSettings,
): Result<Service> {
  const parsed = parseWith(serviceSchema, input);
  if (!parsed.ok) return parsed;
  const discount = percentOfCents(
    parsed.value.priceCents,
    settings.referralDiscountPercent,
    { cents: ["priceCents"] },
  );
  if (!discount.ok) return discount;
  if (parsed.value.priceCents - discount.value < settings.depositCents) {
    return err("price_below_deposit", ["priceCents"]);
  }
  return parsed;
}

/** The date choice of a request: a holiday slot or preferred times. */
export type ServiceRequestChoice = Pick<
  Booking,
  "preferredTimes" | "holidaySlot"
>;

/** Whether `service` can be requested with this date choice. */
export function checkServiceRequest(
  service: Service,
  choice: ServiceRequestChoice,
): Result<Service> {
  if (!service.active) return err("service_inactive", ["serviceId"]);
  const hasSlot = choice.holidaySlot !== undefined;
  const hasTimes = choice.preferredTimes.length > 0;
  if (service.availability === "holiday") {
    if (hasTimes) return err("preferred_times_not_allowed", ["preferredTimes"]);
    if (!hasSlot) return err("holiday_slot_required", ["holidaySlot"]);
  } else {
    if (hasSlot) return err("holiday_slot_not_allowed", ["holidaySlot"]);
    if (!hasTimes) return err("preferred_times_required", ["preferredTimes"]);
  }
  return ok(service);
}
