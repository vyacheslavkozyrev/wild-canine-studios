import type { BookingRequestRow } from "@wcs/server";
import Link from "next/link";
import { adminTranslator } from "../../../i18n/admin";
import { formatAdminDateTime } from "../../../site/format";
import styles from "./bookings.module.css";

// The booking requests, newest first (F-15 AC-029, screen 14): a table from
// 1024 px, each row a card below; the client's name opens the request.

export function BookingsList({
  rows,
  labelledBy,
}: {
  rows: readonly BookingRequestRow[];
  /** The id of the heading that names the list. */
  labelledBy: string;
}) {
  const t = adminTranslator();
  return (
    <>
      <table className={styles.table} aria-labelledby={labelledBy}>
        <thead>
          <tr>
            {(
              ["client", "service", "received", "status", "release"] as const
            ).map((column) => (
              <th key={column} scope="col">
                {t(`Bookings.columns.${column}`)}
              </th>
            ))}
            <td />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className={styles.row}>
              <th scope="row" className={styles.name}>
                <Link
                  href={`/admin/bookings/${encodeURIComponent(row.id)}`}
                  aria-label={t("Bookings.openLabel", { name: row.clientName })}
                >
                  {row.clientName}
                </Link>
              </th>
              <td className={styles.service}>{row.serviceName}</td>
              <td className={styles.received}>
                {formatAdminDateTime(row.createdAt)}
              </td>
              <td className={styles.status}>
                <span className={styles.tag}>
                  {t(`Bookings.status.${row.status}`)}
                </span>
              </td>
              <td className={styles.release}>
                {t("Bookings.summary", {
                  signed: row.signedCount,
                  required: row.requiredCount,
                })}
              </td>
              <td className={styles.open} aria-hidden="true">
                {t("Bookings.open")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.note}>
        {t("Bookings.count", { count: rows.length })}
      </p>
    </>
  );
}
