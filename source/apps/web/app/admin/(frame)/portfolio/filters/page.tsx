import type { AdminPortfolioFilter } from "@wcs/server";
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "../../../../../auth/guard";
import { MessageBand } from "../../../../../components/admin/form/message-band";
import { FiltersList } from "../../../../../components/admin/portfolio/filters-list";
import styles from "../../../../../components/admin/portfolio/filters.module.css";
import { adminTranslator } from "../../../../../i18n/admin";
import {
  ContentReadError,
  storedPortfolioFilters,
} from "../../../../../site/content";

const t = adminTranslator();
const TITLE_ID = "portfolio-filters-title";

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("PortfolioFilters.title") }),
};

/** The filters with their photo counts, or `null` when they can't be read
 * (F-31 AC-011); the failed read is logged by document type and code only. */
async function readFilters(): Promise<readonly AdminPortfolioFilter[] | null> {
  try {
    return await storedPortfolioFilters();
  } catch (error) {
    if (error instanceof ContentReadError) return null;
    throw error;
  }
}

// The portfolio filters at `/admin/portfolio/filters` (F-31 AC-006, AC-011;
// screens 01, 05 and 10), read fresh.
export default async function PortfolioFiltersPage() {
  const session = await requireAdminPage("/admin/portfolio/filters");
  if (session.status !== "admin") return null;
  const filters = await readFilters();
  return (
    <>
      <nav
        aria-label={t("PortfolioFilters.breadcrumb")}
        className={styles.breadcrumb}
      >
        <Link href="/admin/portfolio">{t("Sections.portfolio")}</Link>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{t("PortfolioFilters.title")}</span>
      </nav>
      <div className={styles.header}>
        <h1 className={styles.title} id={TITLE_ID}>
          {t("PortfolioFilters.title")}
        </h1>
        <p className={styles.lead}>{t("PortfolioFilters.lead")}</p>
      </div>
      {filters === null ? (
        <div className={styles.message}>
          <MessageBand tone="error">
            {t("PortfolioFilters.unavailable")}
          </MessageBand>
          <Link className={styles.retry} href="/admin/portfolio/filters">
            {t("PortfolioFilters.tryAgain")}
          </Link>
        </div>
      ) : filters.length === 0 ? (
        <p className={styles.empty}>{t("PortfolioFilters.empty")}</p>
      ) : (
        <FiltersList filters={filters} labelledBy={TITLE_ID} />
      )}
    </>
  );
}
