import type { PricingSettingsDocument, ServiceDocument } from "@wcs/core";
import type { Metadata } from "next";
import { requireAdminPage } from "../../../../auth/guard";
import { MessageBand } from "../../../../components/admin/form/message-band";
import { LeaveLink } from "../../../../components/admin/form/unsaved-changes";
import { PricesForm } from "../../../../components/admin/services/prices-form";
import { ServicesOrder } from "../../../../components/admin/services/services-order";
import styles from "../../../../components/admin/services/services.module.css";
import { adminTranslator } from "../../../../i18n/admin";
import {
  ContentReadError,
  storedPricingSettings,
  storedServices,
} from "../../../../site/content";

const t = adminTranslator();
const TITLE_ID = "services-title";

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Sections.services") }),
};

type Catalog = {
  readonly services: readonly ServiceDocument[];
  readonly settings: PricingSettingsDocument;
};

/**
 * The services in sort order and the pricing settings, or `null` when either
 * can't be read: either failure shows the error in place of the list and the
 * Prices and delivery form (F-11 AC-006). The failed read is logged by
 * document type and code only.
 */
async function readCatalog(): Promise<Catalog | null> {
  try {
    const [services, settings] = await Promise.all([
      storedServices(),
      storedPricingSettings(),
    ]);
    return { services, settings };
  } catch (error) {
    if (error instanceof ContentReadError) return null;
    throw error;
  }
}

// The Services section at `/admin/services` (F-11 AC-004 to AC-006, AC-015 to
// AC-020, AC-025; screens 01 to 05 and 13), read fresh. Its links ask before
// leaving unsaved prices (AC-025).
export default async function ServicesPage() {
  const session = await requireAdminPage("/admin/services");
  if (session.status !== "admin") return null;
  const catalog = await readCatalog();
  if (catalog === null) {
    return (
      <>
        <h1 className={styles.title}>{t("Sections.services")}</h1>
        <div className={styles.unavailable}>
          <MessageBand tone="error">{t("Services.unavailable")}</MessageBand>
          <p className={styles.reload}>{t("Services.reload")}</p>
        </div>
      </>
    );
  }
  return (
    <>
      <div className={styles.header}>
        <h1 className={styles.title} id={TITLE_ID}>
          {t("Sections.services")}
        </h1>
        <p className={styles.lead}>{t("Services.lead")}</p>
        <LeaveLink className={styles.add} href="/admin/services/new">
          {t("Services.add")}
        </LeaveLink>
      </div>
      <ServicesOrder services={catalog.services} labelledBy={TITLE_ID} />
      <PricesForm settings={catalog.settings} services={catalog.services} />
    </>
  );
}
