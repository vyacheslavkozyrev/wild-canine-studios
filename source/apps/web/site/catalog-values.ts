import {
  SERVICE_AREA,
  STUDIO,
  type Service,
  type ServiceArea,
  type StudioSettings,
} from "@wcs/core";
import { readers, type CatalogReader } from "@wcs/server";
import type { ValueField } from "../content/load";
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
 * The value fields of the content files (F-06 D5), read from the catalog when
 * a page is built, so a page text always shows the catalog's amounts and
 * periods (AC-014); the service radius comes from the service area and the
 * email from the studio settings (D8).
 */
export async function catalogValues(
  locale: string,
  catalog: CatalogReader = readers().catalog,
  studio: StudioSettings = STUDIO,
  area: ServiceArea = SERVICE_AREA,
): Promise<Readonly<Record<ValueField, string>>> {
  const [settings, services] = await Promise.all([
    catalog.pricingSettings(),
    catalog.activeServices(),
  ]);
  return {
    deposit: formatUsd(settings.depositCents),
    extraPhoto: formatUsd(settings.extraPhotoCents),
    deliveryDays: String(settings.deliveryDays),
    galleryDays: String(settings.galleryWindowDays),
    restoringFee: formatUsd(settings.restoringFeeCents),
    referralPercent: String(settings.referralDiscountPercent),
    sessionMinutes: sessionMinutesList(services, locale),
    radiusMiles: String(area.radiusMiles),
    email: studio.email,
  };
}
