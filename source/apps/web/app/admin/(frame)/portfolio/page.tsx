import type { AdminPortfolioPhoto } from "@wcs/server";
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "../../../../auth/guard";
import { MessageBand } from "../../../../components/admin/form/message-band";
import { PortfolioOrder } from "../../../../components/admin/portfolio/portfolio-order";
import styles from "../../../../components/admin/portfolio/portfolio.module.css";
import { adminTranslator } from "../../../../i18n/admin";
import {
  ContentReadError,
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

// The Portfolio section at `/admin/portfolio` (F-10 AC-018, AC-020; screens
// 07, 09, 10 and 18), read fresh.
export default async function PortfolioPage() {
  const session = await requireAdminPage("/admin/portfolio");
  if (session.status !== "admin") return null;
  const photos = await readPhotos();
  const header = (
    <div className={styles.header}>
      <h1 className={styles.title} id={TITLE_ID}>
        {t("Sections.portfolio")}
      </h1>
      <p className={styles.lead}>{t("Portfolio.lead")}</p>
      <Link className={styles.add} href="/admin/portfolio/new">
        {t("Portfolio.add")}
      </Link>
    </div>
  );
  if (photos === null) {
    return (
      <>
        {header}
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
      <PortfolioOrder photos={photos} labelledBy={TITLE_ID} />
    </>
  );
}
