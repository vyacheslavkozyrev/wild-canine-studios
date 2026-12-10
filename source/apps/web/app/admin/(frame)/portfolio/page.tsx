import type { AdminPortfolioPhoto } from "@wcs/server";
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "../../../../auth/guard";
import { MessageBand } from "../../../../components/admin/form/message-band";
import { PortfolioOrder } from "../../../../components/admin/portfolio/portfolio-order";
import { DELETED_QUERY } from "../../../../components/admin/portfolio/portfolio-paths";
import styles from "../../../../components/admin/portfolio/portfolio.module.css";
import { adminTranslator } from "../../../../i18n/admin";
import {
  ContentReadError,
  storedPortfolioFilters,
  storedPortfolioPhotos,
} from "../../../../site/content";

const t = adminTranslator();
const TITLE_ID = "portfolio-title";

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Sections.portfolio") }),
};

/** Every photo with its source, or `null` when they can't be read (F-10
 * AC-020); the failed read is logged by document type and code only. */
async function readPhotos(): Promise<readonly AdminPortfolioPhoto[] | null> {
  try {
    return await storedPortfolioPhotos();
  } catch (error) {
    if (error instanceof ContentReadError) return null;
    throw error;
  }
}

/** The English name of each filter by its key; empty when the list can't be
 * read, so the photos show their keys (F-31 AC-013). */
async function readFilterNames(): Promise<Record<string, string>> {
  try {
    const filters = await storedPortfolioFilters();
    return Object.fromEntries(
      filters.map(({ filter }) => [filter.key, filter.name.en]),
    );
  } catch (error) {
    if (error instanceof ContentReadError) return {};
    throw error;
  }
}

// The Portfolio section at `/admin/portfolio` (F-10 AC-018, AC-020; screens
// 07, 09, 10 and 18), read fresh.
export default async function PortfolioPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireAdminPage("/admin/portfolio");
  if (session.status !== "admin") return null;
  const deleted = (await searchParams)[DELETED_QUERY] === "1";
  const photos = await readPhotos();
  const filterNames = photos === null ? {} : await readFilterNames();
  const done = deleted ? (
    <div className={styles.message}>
      <MessageBand tone="success">{t("Portfolio.delete.done")}</MessageBand>
    </div>
  ) : null;
  const header = (
    <div className={styles.header}>
      <h1 className={styles.title} id={TITLE_ID}>
        {t("Sections.portfolio")}
      </h1>
      <p className={styles.lead}>{t("Portfolio.lead")}</p>
      <div className={styles.actions}>
        <Link className={styles.add} href="/admin/portfolio/filters">
          {t("Portfolio.manageFilters")}
        </Link>
        <Link className={styles.add} href="/admin/portfolio/new">
          {t("Portfolio.add")}
        </Link>
      </div>
    </div>
  );
  if (photos === null) {
    return (
      <>
        {header}
        {done}
        <div className={styles.message}>
          <MessageBand tone="error">{t("Portfolio.unavailable")}</MessageBand>
        </div>
      </>
    );
  }
  if (photos.length === 0) {
    return (
      <>
        {header}
        {done}
        <section className={styles.empty}>
          <h2 className={styles.emptyTitle}>{t("Portfolio.empty")}</h2>
          <p className={styles.emptyHint}>{t("Portfolio.emptyHint")}</p>
          <Link className={styles.add} href="/admin/portfolio/new">
            {t("Portfolio.add")}
          </Link>
        </section>
      </>
    );
  }
  return (
    <>
      {header}
      {done}
      <PortfolioOrder
        photos={photos}
        filterNames={filterNames}
        labelledBy={TITLE_ID}
      />
    </>
  );
}
