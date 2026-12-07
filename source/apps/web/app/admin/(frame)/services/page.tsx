import type { ServiceDocument } from "@wcs/core";
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "../../../../auth/guard";
import { MessageBand } from "../../../../components/admin/form/message-band";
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

/**
 * The services in sort order, or `null` when the services or the pricing
 * settings can't be read: both are read, so either failure shows the error in
 * place of the list and the Prices and delivery form (F-11 AC-006). The failed
 * read is logged by document type and code only.
 */
async function readCatalog(): Promise<readonly ServiceDocument[] | null> {
  try {
    const [services] = await Promise.all([
      storedServices(),
      storedPricingSettings(),
    ]);
    return services;
  } catch (error) {
    if (error instanceof ContentReadError) return null;
    throw error;
  }
}

// The Services section at `/admin/services` (F-11 AC-004 to AC-006, AC-015,
// AC-016; screens 01, 02, 04, 05 and 13), read fresh.
export default async function ServicesPage() {
  const session = await requireAdminPage("/admin/services");
  if (session.status !== "admin") return null;
  const services = await readCatalog();
  if (services === null) {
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
        <Link className={styles.add} href="/admin/services/new">
          {t("Services.add")}
        </Link>
      </div>
      <ServicesOrder services={services} labelledBy={TITLE_ID} />
    </>
  );
}
