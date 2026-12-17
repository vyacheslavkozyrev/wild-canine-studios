import { BOOKING_FILTERS, type BookingFilter } from "@wcs/core";
import type {
  BookingRequestRow,
  FirstChoice,
  GalleryLifecycleSummary,
} from "@wcs/server";
import Link from "next/link";
import { adminTranslator } from "../../../i18n/admin";
import {
  formatAdminDate,
  formatAdminDateTime,
  formatAdminInstantDay,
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

const GALLERY_TONES = {
  open: styles.toneActive,
  restored: styles.toneActive,
  closed: styles.toneClosed,
  photos_deleted: styles.toneEnded,
} as const;

/** F-21 AC-047 (screen 10): the gallery's status and dates; a dash for each when none is published. */
function GalleryCells({
  summary,
}: {
  summary: GalleryLifecycleSummary | undefined;
}) {
  const t = adminTranslator();
  const none = (
    <span role="img" aria-label={t("Bookings.noGallery")}>
      {t("Photos.lifecycle.none")}
    </span>
  );
  const date = (label: "closes" | "deletion", instant: string | undefined) => (
    <td className={styles.galleryDate}>
      <span className={styles.cellLabel}>
        {t("Bookings.cellLabel", { name: t(`Bookings.columns.${label}`) })}{" "}
      </span>
      {instant === undefined ? none : formatAdminInstantDay(instant)}
    </td>
  );
  return (
    <>
      <td className={styles.galleryState}>
        {summary === undefined ? (
          none
        ) : (
          <span className={`${styles.tag} ${GALLERY_TONES[summary.status]}`}>
            {t(`Photos.lifecycle.status.${summary.status}`)}
          </span>
        )}
      </td>
      {date("closes", summary?.closesAt)}
      {date("deletion", summary?.deleteAfter)}
    </>
  );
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
                "gallery",
                "closes",
                "deletion",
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
              <GalleryCells summary={row.gallery} />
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
