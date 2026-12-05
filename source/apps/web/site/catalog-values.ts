import { STUDIO, type StudioSettings } from "@wcs/core";
import { readers, type CatalogReader } from "@wcs/server";
import type { ValueField } from "../content/load";
import { formatUsd } from "./format";

/**
 * The value fields of the content files (F-06 D5), read from the catalog when
 * a page is built, so a page text always shows the catalog's amounts and
 * periods (AC-014); the email comes from the studio settings (D8).
 */
export async function catalogValues(
  catalog: CatalogReader = readers().catalog,
  studio: StudioSettings = STUDIO,
): Promise<Readonly<Record<ValueField, string>>> {
  const settings = await catalog.pricingSettings();
  return {
    deposit: formatUsd(settings.depositCents),
    extraPhoto: formatUsd(settings.extraPhotoCents),
    deliveryDays: String(settings.deliveryDays),
    galleryDays: String(settings.galleryWindowDays),
    restoringFee: formatUsd(settings.restoringFeeCents),
    referralPercent: String(settings.referralDiscountPercent),
    email: studio.email,
  };
}
