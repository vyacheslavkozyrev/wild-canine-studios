import { activeServices, pricingSettings } from "../../../site/content";
import { contentJson, methodNotAllowed } from "../public-endpoint";

/**
 * The active services and the four public pricing settings (F-06 AC-004),
 * each field picked by name so nothing else leaves the server (AC-005), read
 * from the database (F-07 AC-021, AC-022).
 */
export function GET(): Promise<Response> {
  return contentJson(catalog);
}

async function catalog() {
  const [services, settings] = await Promise.all([
    activeServices(),
    pricingSettings(),
  ]);
  return {
    services: services.map((service) => ({
      id: service.id,
      name: { en: service.name.en, es: service.name.es },
      description: { en: service.description.en, es: service.description.es },
      sessionMinutes: service.sessionMinutes,
      photoCount: service.photoCount,
      priceCents: service.priceCents,
      availability: service.availability,
    })),
    settings: {
      depositCents: settings.depositCents,
      extraPhotoCents: settings.extraPhotoCents,
      referralDiscountPercent: settings.referralDiscountPercent,
      deliveryDays: settings.deliveryDays,
    },
  };
}

export const POST = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
export const OPTIONS = methodNotAllowed;
