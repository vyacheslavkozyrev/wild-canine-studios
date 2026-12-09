import type { PricingSettingsDocument, ServiceDocument } from "@wcs/core";
import type { ReferrerOverview } from "@wcs/server";
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "../../../../auth/guard";
import { MessageBand } from "../../../../components/admin/form/message-band";
import { DiscountRateForm } from "../../../../components/admin/referrals/discount-rate-form";
import { ReferralsList } from "../../../../components/admin/referrals/referrals-list";
import styles from "../../../../components/admin/referrals/referrals.module.css";
import { adminTranslator } from "../../../../i18n/admin";
import {
  ContentReadError,
  storedPricingSettings,
  storedReferrers,
  storedServices,
} from "../../../../site/content";

const t = adminTranslator();
const LIST_TITLE_ID = "referrers-title";

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Sections.referrals") }),
};

type Referrals = {
  readonly referrers: readonly ReferrerOverview[];
  readonly settings: PricingSettingsDocument;
  readonly services: readonly ServiceDocument[];
};

/** Every referrer with their totals, and what the discount-rate form needs,
 * or `null` when they can't be read (F-13 AC-011); the failed read is logged
 * by document type and code only. */
async function readReferrals(): Promise<Referrals | null> {
  try {
    const [referrers, settings, services] = await Promise.all([
      storedReferrers(),
      storedPricingSettings(),
      storedServices(),
    ]);
    return { referrers, settings, services };
  } catch (error) {
    if (error instanceof ContentReadError) return null;
    throw error;
  }
}

// The Referrals section at `/admin/referrals` (F-13 AC-008, AC-011; screens
// 01 to 03), read fresh.
export default async function ReferralsPage() {
  const session = await requireAdminPage("/admin/referrals");
  if (session.status !== "admin") return null;
  const referrals = await readReferrals();
  if (referrals === null) {
    return (
      <>
        <h1 className={styles.title}>{t("Sections.referrals")}</h1>
        <div className={styles.message}>
          <MessageBand tone="error">{t("Referrals.unavailable")}</MessageBand>
        </div>
      </>
    );
  }
  return (
    <>
      <div className={styles.header}>
        <h1 className={styles.title}>{t("Sections.referrals")}</h1>
        <p className={styles.lead}>{t("Referrals.lead")}</p>
      </div>
      <DiscountRateForm
        percent={referrals.settings.referralDiscountPercent}
        depositCents={referrals.settings.depositCents}
        services={referrals.services}
      />
      <div className={styles.listHeader}>
        <h2 className={styles.listTitle} id={LIST_TITLE_ID}>
          {t("Referrals.listTitle")}
        </h2>
        <Link className={styles.add} href="/admin/referrals/new">
          {t("Referrals.add")}
        </Link>
      </div>
      {referrals.referrers.length === 0 ? (
        <section className={styles.empty}>
          <h3 className={styles.emptyTitle}>{t("Referrals.empty")}</h3>
          <p className={styles.emptyHint}>{t("Referrals.emptyHint")}</p>
        </section>
      ) : (
        <ReferralsList
          referrers={referrals.referrers}
          labelledBy={LIST_TITLE_ID}
        />
      )}
    </>
  );
}
