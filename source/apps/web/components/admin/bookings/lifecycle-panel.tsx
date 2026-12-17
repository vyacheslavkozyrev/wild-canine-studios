import type { GalleryLifecycleView } from "@wcs/server";
import { adminTranslator } from "../../../i18n/admin";
import { formatAdminInstantDay, formatDollars } from "../../../site/format";
import styles from "./bookings.module.css";

// The gallery lifecycle of a booking's Photos page (F-21 AC-045, AC-046,
// AC-048; screens 06 to 09): the dates as the end of the day in Chicago, the
// status, the restoring payments with the "needs a refund" flag, and the
// reminder history. Dates only, no manual action. For a booking whose photos
// were deleted it says so and shows no photo or link. No email address, token
// or link appears here.
export function LifecyclePanel({
  lifecycle,
}: {
  lifecycle: GalleryLifecycleView;
}) {
  const t = adminTranslator();
  const day = (instant: string) =>
    t("Photos.lifecycle.endOfDay", { date: formatAdminInstantDay(instant) });
  const deleted = lifecycle.photosDeletedAt;
  const none = t("Photos.lifecycle.none");
  return (
    <section className={styles.lifecyclePanel} aria-labelledby="lifecycle-h">
      <h2 id="lifecycle-h" className={styles.lifecycleTitle}>
        {t("Photos.lifecycle.title")}
      </h2>
      <dl className={styles.lifecycleDates}>
        <dt>{t("Photos.lifecycle.published")}</dt>
        <dd>{formatAdminInstantDay(lifecycle.publishedAt)}</dd>
        <dt>{t("Photos.lifecycle.closes")}</dt>
        <dd>{day(lifecycle.closesAt)}</dd>
        <dt>{t("Photos.lifecycle.reopenedUntil")}</dt>
        <dd>
          {lifecycle.reopenedUntil === undefined
            ? none
            : day(lifecycle.reopenedUntil)}
        </dd>
        <dt>{t("Photos.lifecycle.deletion")}</dt>
        <dd>
          {deleted === undefined
            ? day(lifecycle.deleteAfter)
            : t("Photos.lifecycle.done", {
                date: formatAdminInstantDay(deleted),
              })}
        </dd>
        <dt>{t("Photos.lifecycle.status.label")}</dt>
        <dd>{t(`Photos.lifecycle.status.${lifecycle.status}`)}</dd>
      </dl>
      {deleted === undefined ? null : (
        <>
          <h3 className={styles.lifecycleHeading}>
            {t("Photos.lifecycle.deleted.title")}
          </h3>
          <p className={styles.lifecycleNote}>
            {t("Photos.lifecycle.deleted.text", {
              date: formatAdminInstantDay(deleted),
            })}
          </p>
          <p className={styles.lifecycleNote}>
            {t("Photos.lifecycle.deleted.kept")}
          </p>
        </>
      )}
      <h3 className={styles.lifecycleHeading}>
        {t("Photos.lifecycle.payments.title")}
      </h3>
      {lifecycle.restoringPayments.length === 0 ? (
        <p className={styles.lifecycleNote}>
          {t("Photos.lifecycle.payments.none")}
        </p>
      ) : (
        <ul className={styles.lifecycleList}>
          {lifecycle.restoringPayments.map((payment) => (
            <li key={payment.id}>
              {t("Photos.lifecycle.payments.line", {
                date: formatAdminInstantDay(payment.at),
                amount: formatDollars(payment.amountCents),
              })}
              {" · "}
              {t(`Photos.lifecycle.payments.status.${payment.status}`)}
              {payment.needsRefund === undefined ? null : (
                <>
                  {" · "}
                  <span className={styles.lifecycleFlag}>
                    {t("Photos.lifecycle.payments.needsRefund")}
                  </span>
                  <br />
                  <span className={styles.lifecycleNote}>
                    {t(`Photos.lifecycle.payments.${payment.needsRefund}`)}
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <h3 className={styles.lifecycleHeading}>
        {t("Photos.lifecycle.reminders.title")}
      </h3>
      {lifecycle.reminders.length === 0 ? (
        <p className={styles.lifecycleNote}>
          {t("Photos.lifecycle.reminders.none")}
        </p>
      ) : (
        <ul className={styles.lifecycleList}>
          {lifecycle.reminders.map((reminder) => (
            <li key={`${reminder.kind}-${reminder.forDate}-${reminder.at}`}>
              {t(`Photos.lifecycle.reminders.${reminder.kind}`, {
                date: formatAdminInstantDay(reminder.at),
                forDate: formatAdminInstantDay(reminder.forDate),
              })}
              {" · "}
              {reminder.state === "sent"
                ? t("Photos.lifecycle.reminders.sent")
                : t("Photos.lifecycle.reminders.failed", {
                    code: reminder.reason ?? "unknown",
                  })}
            </li>
          ))}
        </ul>
      )}
      <p className={styles.lifecycleNote}>
        {t("Photos.lifecycle.reminders.texts")}
      </p>
    </section>
  );
}
