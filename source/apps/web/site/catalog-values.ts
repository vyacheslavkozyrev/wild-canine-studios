import type { Service } from "@wcs/core";
import type { ValueField } from "./value-fields";
import { activeServices, pricingSettings, studioSettings } from "./content";
import { formatUsd } from "./format";

/**
 * The session lengths of the active services, each once, shortest first, as
 * a list in the page's language ("20, 45, or 60"; "20, 45 o 60"), so a page
 * text never states a length the catalog no longer has (F-06 D5). Empty when
 * no service is active, which fails the build naming the field.
 */
export function sessionMinutesList(
  services: readonly Service[],
  locale: string,
): string {
  const minutes = [
    ...new Set(services.map((service) => service.sessionMinutes)),
  ].sort((a, b) => a - b);
  return new Intl.ListFormat(locale, {
    style: "long",
    type: "disjunction",
  }).format(minutes.map(String));
}

/**
 * The value fields of the page texts (F-06 D5), read with the page, so a page
 * text always shows the catalog's amounts and periods (AC-014) and the studio
 * settings' service radius and email (F-07 AC-015).
 */
export async function catalogValues(
  locale: string,
): Promise<Readonly<Record<ValueField, string>>> {
  const [settings, services, studio] = await Promise.all([
    pricingSettings(),
    activeServices(),
    studioSettings(),
  ]);
  return {
    deposit: formatUsd(settings.depositCents),
    extraPhoto: formatUsd(settings.extraPhotoCents),
    deliveryDays: String(settings.deliveryDays),
    galleryDays: String(settings.galleryWindowDays),
    restoringFee: formatUsd(settings.restoringFeeCents),
    referralPercent: String(settings.referralDiscountPercent),
    sessionMinutes: sessionMinutesList(services, locale),
    radiusMiles: String(studio.serviceArea.radiusMiles),
    email: studio.email,
    phone: studio.phone,
    instagram:
      studio.instagramHandle === "" ? "" : `@${studio.instagramHandle}`,
  };
}
