import { parseBookingFilter } from "@wcs/core";
import type { Metadata } from "next";
import { requireAdminPage } from "../../../../auth/guard";
import { MessageBand } from "../../../../components/admin/form/message-band";
import {
  BookingFilters,
  BookingsList,
} from "../../../../components/admin/bookings/bookings-list";
import styles from "../../../../components/admin/bookings/bookings.module.css";
import { adminTranslator } from "../../../../i18n/admin";
import {
  BookingReadError,
  storedBookingList,
} from "../../../../site/admin-bookings";

const t = adminTranslator();
const LIST_TITLE_ID = "bookings-title";

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Sections.requests") }),
};

// The Requests section at `/admin/bookings` (F-15 AC-029, AC-034; screen 14),
// read fresh; the title holds no client data.
export default async function BookingsPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
} = {}) {
  const session = await requireAdminPage("/admin/bookings");
  if (session.status !== "admin") return null;
  const filter = parseBookingFilter((await searchParams)?.filter);
  let list: Awaited<ReturnType<typeof storedBookingList>>;
  try {
    list = await storedBookingList(filter);
  } catch (error) {
    if (!(error instanceof BookingReadError)) throw error;
    return (
      <>
        <h1 className={styles.title}>{t("Sections.requests")}</h1>
        <div className={styles.message}>
          <MessageBand tone="error">{t("Bookings.unavailable")}</MessageBand>
        </div>
      </>
    );
  }
  return (
    <>
      <div className={styles.header}>
        <h1 className={styles.title} id={LIST_TITLE_ID}>
          {t("Sections.requests")}
        </h1>
        <p className={styles.lead}>{t("Bookings.lead")}</p>
      </div>
      {list.total === 0 ? (
        <section className={styles.empty}>
          <h2 className={styles.emptyTitle}>{t("Bookings.empty")}</h2>
          <p className={styles.emptyHint}>{t("Bookings.emptyHint")}</p>
        </section>
      ) : (
        <>
          <BookingFilters current={filter} counts={list.counts} />
          {list.rows.length === 0 ? (
            <section className={styles.empty}>
              <h2 className={styles.emptyTitle}>{t("Bookings.emptyFilter")}</h2>
              <p className={styles.emptyHint}>
                {t("Bookings.emptyFilterHint")}
              </p>
            </section>
          ) : (
            <BookingsList
              rows={list.rows}
              total={list.total}
              labelledBy={LIST_TITLE_ID}
            />
          )}
        </>
      )}
    </>
  );
}
