import type { PricingSettingsDocument, ServiceDocument } from "@wcs/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdminPage } from "../../../../../auth/guard";
import { MessageBand } from "../../../../../components/admin/form/message-band";
import { ServiceForm } from "../../../../../components/admin/services/service-form";
import { ADDED_QUERY } from "../../../../../components/admin/services/service-paths";
import styles from "../../../../../components/admin/services/services.module.css";
import { adminTranslator } from "../../../../../i18n/admin";
import {
  ContentReadError,
  storedPricingSettings,
  storedServices,
} from "../../../../../site/content";

type ServiceProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Sections.services") }),
};

type Stored = {
  readonly service: ServiceDocument | undefined;
  readonly settings: PricingSettingsDocument;
};

/**
 * The service `id` names (or `undefined`) and the pricing settings its price
 * is checked against, or `null` when either can't be read (F-11 AC-006); the
 * failed read is logged by document type and code only.
 */
async function readService(id: string): Promise<Stored | null> {
  try {
    const [services, settings] = await Promise.all([
      storedServices(),
      storedPricingSettings(),
    ]);
    return { service: services.find((entry) => entry.id === id), settings };
  } catch (error) {
    if (error instanceof ContentReadError) return null;
    throw error;
  }
}

// A service's form at `/admin/services/<id>` (F-11 AC-006 to AC-011, AC-025;
// screens 06 to 09), read fresh; an unknown id answers 404 after the guard,
// so a visitor with no session learns nothing. Opened by the add form with
// `?added=1`, it says the service was added (AC-013, screen 12).
export default async function ServicePage({
  params,
  searchParams,
}: ServiceProps) {
  const { id } = await params;
  const session = await requireAdminPage(
    `/admin/services/${encodeURIComponent(id)}`,
  );
  if (session.status !== "admin") return null;
  const stored = await readService(id);
  if (stored === null) {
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
  if (stored.service === undefined) notFound();
  const added = (await searchParams)[ADDED_QUERY] === "1";
  return (
    <ServiceForm
      service={stored.service}
      settings={stored.settings}
      added={added}
    />
  );
}
