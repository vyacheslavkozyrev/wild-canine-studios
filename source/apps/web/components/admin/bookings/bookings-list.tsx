import { BOOKING_FILTERS, type BookingFilter } from "@wcs/core";
import type { BookingRequestRow, FirstChoice } from "@wcs/server";
import Link from "next/link";
import { adminTranslator } from "../../../i18n/admin";
import {
  formatAdminDate,
  formatAdminDateTime,
  formatAdminInstantMonthDay,
  formatSlotTime,
} from "../../../site/format";
import styles from "./bookings.module.css";
import { StatusTag } from "./status-tag";

// The booking requests, newest first (F-15 AC-029, screen 14): a table from
// 1024 px, each row a card below; the client's name opens the request.

/** The filter row: each state a link, so it can be bookmarked (F-16 AC-001). */
export function BookingFilters({
  current,
  counts,
}: {
  current: BookingFilter;
  counts: Record<BookingFilter, number>;
}) {
  const t = adminTranslator();
  return (
    <nav className={styles.filters} aria-label={t("Bookings.filtersLabel")}>
      {BOOKING_FILTERS.map((filter) => (
        <Link
          key={filter}
          href={`/admin/bookings?filter=${filter}`}
          className={styles.filter}
          aria-current={filter === current ? "page" : undefined}
        >
          {t(`Bookings.filters.${filter}`, { count: counts[filter] })}
        </Link>
      ))}
    </nav>
  );
}

function ChoiceText({
  choice,
  more,
}: {
  choice: FirstChoice | undefined;
  more: number | undefined;
}) {
  const t = adminTranslator();
  if (choice === undefined) return t("Bookings.noDeposit");
  if (choice.kind === "holiday") {
    const time = formatSlotTime(choice.startTime);
    return choice.date === ""
      ? t("Bookings.holidaySlotNoDate", { time })
      : t("Bookings.holidaySlot", { date: formatAdminDate(choice.date), time });
  }
  const text = t("Bookings.preferredChoice", {
    date: formatAdminDate(choice.date),
    band: t(`Bookings.bands.${choice.band as "morning"}`),
  });
  return more === undefined
    ? text
    : `${text} ${t("Bookings.moreChoices", { count: more })}`;
}

export function BookingsList({
  rows,
  total,
  labelledBy,
}: {
  rows: readonly BookingRequestRow[];
  /** Every request of every state, the "of M" of the count line. */
  total: number;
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
              [
                "client",
                "service",
                "asked",
                "status",
                "release",
                "deposit",
              ] as const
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
                <ChoiceText choice={row.firstChoice} more={row.moreChoices} />
              </td>
              <td className={styles.status}>
                <StatusTag status={row.status} />
              </td>
              <td className={styles.release}>
                {t("Bookings.summary", {
                  signed: row.signedCount,
                  required: row.requiredCount,
                })}
              </td>
              <td className={styles.deposit}>
                {row.depositDeadline === undefined ? (
                  t("Bookings.noDeposit")
                ) : row.overdue ? (
                  <span className={styles.overdue}>
                    {t("Bookings.overdue", {
                      date: formatAdminInstantMonthDay(row.depositDeadline),
                    })}
                  </span>
                ) : (
                  formatAdminDateTime(row.depositDeadline)
                )}
              </td>
              <td className={styles.open}>
                {/* The name already links here; this is the same link for a pointer, kept out of the tab order. */}
                <Link
                  href={`/admin/bookings/${encodeURIComponent(row.id)}`}
                  tabIndex={-1}
                  aria-hidden="true"
                >
                  {t("Bookings.open")}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.note}>
        {t("Bookings.count", { shown: rows.length, total })}
        {rows.some((row) => row.overdue) && ` ${t("Bookings.overdueNote")}`}
      </p>
    </>
  );
}
