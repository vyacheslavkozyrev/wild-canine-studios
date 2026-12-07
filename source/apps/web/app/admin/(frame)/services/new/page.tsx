import type { PricingSettingsDocument } from "@wcs/core";
import type { Metadata } from "next";
import { requireAdminPage } from "../../../../../auth/guard";
import { MessageBand } from "../../../../../components/admin/form/message-band";
import { AddServiceForm } from "../../../../../components/admin/services/service-form";
import styles from "../../../../../components/admin/services/services.module.css";
import { adminTranslator } from "../../../../../i18n/admin";
import {
  ContentReadError,
  storedPricingSettings,
} from "../../../../../site/content";

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Services.add") }),
};

/**
 * The pricing settings a new price is checked against, or `null` when they
 * can't be read (F-11 AC-006); the failed read is logged by document type and
 * code only.
 */
async function readSettings(): Promise<PricingSettingsDocument | null> {
  try {
    return await storedPricingSettings();
  } catch (error) {
    if (error instanceof ContentReadError) return null;
    throw error;
  }
}

// Adding a service at `/admin/services/new` (F-11 AC-012 to AC-014, AC-025;
// screens 10 to 12): the service form, empty, with the availability choice.
export default async function NewServicePage() {
  const session = await requireAdminPage("/admin/services/new");
  if (session.status !== "admin") return null;
  const settings = await readSettings();
  if (settings === null) {
    return (
      <>
        <h1 className={styles.title}>{t("Services.add")}</h1>
        <div className={styles.unavailable}>
          <MessageBand tone="error">{t("Services.unavailable")}</MessageBand>
          <p className={styles.reload}>{t("Services.reload")}</p>
        </div>
      </>
    );
  }
  return <AddServiceForm settings={settings} />;
}
