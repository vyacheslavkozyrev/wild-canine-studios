import type { HolidayDateDocument } from "@wcs/core";
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "../../../../auth/guard";
import { MessageBand } from "../../../../components/admin/form/message-band";
import { HolidaysList } from "../../../../components/admin/holidays/holidays-list";
import styles from "../../../../components/admin/holidays/holidays.module.css";
import { adminTranslator } from "../../../../i18n/admin";
import { ContentReadError, storedHolidayDates } from "../../../../site/content";

const t = adminTranslator();
const TITLE_ID = "holidays-title";

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Sections.holidays") }),
};

/** Every date in date order, or `null` when they can't be read (F-12
 * AC-009); the failed read is logged by document type and code only. */
async function readDates(): Promise<readonly HolidayDateDocument[] | null> {
  try {
    return await storedHolidayDates();
  } catch (error) {
    if (error instanceof ContentReadError) return null;
    throw error;
  }
}

// The Holiday dates section at `/admin/holidays` (F-12 AC-007, AC-009;
// screens 01 to 03), read fresh.
export default async function HolidaysPage() {
  const session = await requireAdminPage("/admin/holidays");
  if (session.status !== "admin") return null;
  const dates = await readDates();
  if (dates === null) {
    return (
      <>
        <h1 className={styles.title}>{t("Sections.holidays")}</h1>
        <div className={styles.message}>
          <MessageBand tone="error">{t("Holidays.unavailable")}</MessageBand>
        </div>
      </>
    );
  }
  const add = (
    <Link className={styles.add} href="/admin/holidays/new">
      {t("Holidays.add")}
    </Link>
  );
  return (
    <>
      <div className={styles.header}>
        <h1 className={styles.title} id={TITLE_ID}>
          {t("Sections.holidays")}
        </h1>
        <p className={styles.lead}>{t("Holidays.lead")}</p>
        {add}
      </div>
      {dates.length === 0 ? (
        <section className={styles.empty}>
          <h2 className={styles.emptyTitle}>{t("Holidays.empty")}</h2>
          <p className={styles.emptyHint}>{t("Holidays.emptyHint")}</p>
        </section>
      ) : (
        <HolidaysList dates={dates} labelledBy={TITLE_ID} />
      )}
    </>
  );
}
