"use client";

import type { HolidayDateDocument, HolidaySlotStatus } from "@wcs/core";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { formatAdminDate, formatAdminDay } from "../../../site/format";
import styles from "./holidays.module.css";

// The holiday dates in date order (F-12 AC-007, screen 01): a table from
// 1024 px, each row a card below; the date opens the date's page.

const COUNTED = ["free", "held", "booked", "closed"] as const;

const countOf = (date: HolidayDateDocument, status: HolidaySlotStatus) =>
  date.slots.filter((slot) => slot.status === status).length;

/** The date's windows in time order: "10:00–10:30, 11:00–11:45". */
const windowsOf = (date: HolidayDateDocument) =>
  [...date.slots]
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .map((slot) => `${slot.startTime}–${slot.endTime}`)
    .join(", ");

export function HolidaysList({
  dates,
  labelledBy,
}: {
  dates: readonly HolidayDateDocument[];
  /** The id of the heading that names the list. */
  labelledBy: string;
}) {
  const t = useTranslations("Admin.Holidays");
  return (
    <>
      <table className={styles.table} aria-labelledby={labelledBy}>
        <thead>
          <tr>
            <th scope="col">{t("columns.date")}</th>
            <th scope="col">{t("columns.windows")}</th>
            <th scope="col">{t("columns.delivery")}</th>
            <th scope="col">{t("columns.status")}</th>
            {COUNTED.map((status) => (
              <th key={status} scope="col">
                {t(`columns.${status}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {dates.map((date) => (
            <tr key={date.id} className={styles.row}>
              <th scope="row" className={styles.date}>
                <Link href={`/admin/holidays/${date.id}`}>
                  {formatAdminDate(date.date)}
                </Link>
              </th>
              <td className={styles.windows}>{windowsOf(date)}</td>
              <td className={styles.delivery}>
                <span className={styles.label}>{t("columns.delivery")}</span>
                {formatAdminDay(date.deliveryDate)}
              </td>
              <td className={styles.status}>
                <span
                  className={`${styles.tag} ${date.published ? styles.published : styles.draft}`}
                >
                  {date.published ? t("status.published") : t("status.draft")}
                </span>
              </td>
              {COUNTED.map((status) => (
                <td key={status} className={styles.count}>
                  <span className={styles.label}>{t(`columns.${status}`)}</span>
                  {countOf(date, status)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.note}>{t("note")}</p>
    </>
  );
}
