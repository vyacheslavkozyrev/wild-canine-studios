import type { Metadata } from "next";
import { requireAdminPage } from "../../../../auth/guard";
import { MessageBand } from "../../../../components/admin/form/message-band";
import { BookingsList } from "../../../../components/admin/bookings/bookings-list";
import styles from "../../../../components/admin/bookings/bookings.module.css";
import { adminTranslator } from "../../../../i18n/admin";
import {
  BookingReadError,
  storedBookingRequests,
} from "../../../../site/admin-bookings";

const t = adminTranslator();
const LIST_TITLE_ID = "bookings-title";

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Sections.requests") }),
};

// The Requests section at `/admin/bookings` (F-15 AC-029, AC-034; screen 14),
// read fresh; the title holds no client data.
export default async function BookingsPage() {
  const session = await requireAdminPage("/admin/bookings");
  if (session.status !== "admin") return null;
  let rows: Awaited<ReturnType<typeof storedBookingRequests>>;
  try {
    rows = await storedBookingRequests();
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
      {rows.length === 0 ? (
        <section className={styles.empty}>
          <h2 className={styles.emptyTitle}>{t("Bookings.empty")}</h2>
          <p className={styles.emptyHint}>{t("Bookings.emptyHint")}</p>
        </section>
      ) : (
        <BookingsList rows={rows} labelledBy={LIST_TITLE_ID} />
      )}
    </>
  );
}
