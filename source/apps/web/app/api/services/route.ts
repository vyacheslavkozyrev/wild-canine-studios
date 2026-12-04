import { readers } from "@wcs/server";
import { methodNotAllowed, publicJson } from "../public-endpoint";

/**
 * The active services and the four public pricing settings (F-06 AC-004),
 * each field picked by name so nothing else leaves the server (AC-005).
 */
export async function GET(): Promise<Response> {
  const { catalog } = readers();
  const [services, settings] = await Promise.all([
    catalog.activeServices(),
    catalog.pricingSettings(),
  ]);
  return publicJson({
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
  });
}

export const POST = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
export const OPTIONS = methodNotAllowed;
