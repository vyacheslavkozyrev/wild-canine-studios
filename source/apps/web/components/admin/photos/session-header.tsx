import type { DeliveryDueStatus } from "@wcs/core";
import type { SessionBookingHeader } from "@wcs/server";
import Link from "next/link";
import { adminTranslator } from "../../../i18n/admin";
import { formatAdminDate, formatAdminInstantFull } from "../../../site/format";
import { StatusTag } from "../bookings/status-tag";
import styles from "./photos.module.css";

/** The booking line of the page: client and service, state, session time and
 * included count (F-17 AC-001, screen 01). */
export function SessionHeader({ booking }: { booking: SessionBookingHeader }) {
  const t = adminTranslator();
  return (
    <>
      <nav aria-label={t("Photos.breadcrumb")} className={styles.breadcrumb}>
        <Link href="/admin/sessions">{t("Photos.back")}</Link>
      </nav>
      <div className={styles.nameLine}>
        <h1 className={styles.title}>
          {t("Photos.title", {
            client: booking.clientName,
            service: booking.serviceName,
          })}
        </h1>
        <StatusTag status={booking.status} />
      </div>
      <p className={styles.session}>
        {t("Photos.session", {
          when:
            booking.agreedTime === undefined
              ? ""
              : formatAdminInstantFull(booking.agreedTime),
          service: booking.serviceName,
          count: booking.photoCount,
        })}
      </p>
    </>
  );
}

/** The due date and its badge in words (F-17 AC-002, AC-003). */
export function DueLine({
  dueDate,
  due,
  deliveryDays,
}: {
  dueDate: string;
  due: DeliveryDueStatus;
  deliveryDays: number;
}) {
  const t = adminTranslator();
  const date = formatAdminDate(dueDate);
  if (due.kind === "published") return null;
  const line =
    due.kind === "in_days"
      ? t("Photos.due.inDays", { date, days: due.days })
      : due.kind === "today"
        ? t("Photos.due.today", { date })
        : t("Photos.due.overdue", { date, days: due.days });
  const badge =
    due.kind === "in_days"
      ? t("Photos.due.badgeInDays", { days: due.days })
      : due.kind === "today"
        ? t("Photos.due.badgeToday")
        : t("Photos.due.badgeOverdue", { days: due.days });
  return (
    <p className={styles.due}>
      <span className={styles.dueLabel}>{t("Photos.due.label")}</span>
      <span>{line}</span>
      <span
        className={
          due.kind === "overdue"
            ? `${styles.badge} ${styles.badgeOverdue}`
            : styles.badge
        }
      >
        {badge}
      </span>
      <span className={styles.dueNote}>
        {t("Photos.due.note", { days: deliveryDays })}
      </span>
    </p>
  );
}
