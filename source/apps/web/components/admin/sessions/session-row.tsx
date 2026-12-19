import type { SessionRow as SessionRowData } from "@wcs/server";
import { STUDIO_TIME_ZONE } from "@wcs/core";
import Link from "next/link";
import { adminTranslator } from "../../../i18n/admin";
import styles from "./sessions.module.css";

// The day heading, the session row and the notices of the Sessions page (F-34
// screens 01 to 04). A row shows the Chicago time, client, pets, service and
// the state as text, with the Request link and the Photos button; each link
// has an accessible name with the client (AC-009, AC-016).

const dayName = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
});

const timeOfDay = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: STUDIO_TIME_ZONE,
});

/** "10:00 am" for a stored instant, in Chicago time. */
export function formatTime(instant: string): string {
  return timeOfDay
    .format(new Date(instant))
    .replace(/\s?(AM|PM)$/, (_, half: string) => ` ${half.toLowerCase()}`);
}

/** "Saturday, December 19" for a Chicago calendar day (`YYYY-MM-DD`). */
export function DayHeading({ date }: { readonly date: string }) {
  return (
    <h3 className={styles.day}>
      {dayName.format(new Date(`${date}T00:00:00Z`))}
    </h3>
  );
}

export function SessionRow({ row }: { readonly row: SessionRowData }) {
  const t = adminTranslator();
  const state =
    row.status === "confirmed" || row.status === "awaiting_deposit"
      ? t(`Sessions.states.${row.status}`)
      : t(`Bookings.status.${row.status}`);
  const tone =
    row.status === "confirmed" ? styles.toneConfirmed : styles.toneWaiting;
  return (
    <li className={styles.row}>
      <div className={styles.time}>
        <span className={styles.clock}>{formatTime(row.agreedTime)}</span>
        <span className={styles.zone}>{t("Sessions.chicago")}</span>
      </div>
      <div className={styles.who}>
        <span className={styles.client}>{row.clientName}</span>
        <span className={styles.subline}>
          {t("Sessions.subline", {
            pets: row.petNames.join(", "),
            service: row.serviceName,
          })}
        </span>
      </div>
      <span className={`${styles.tag} ${tone}`}>{state}</span>
      <div className={styles.actions}>
        <Link
          className={styles.requestLink}
          href={`/admin/bookings/${row.bookingId}`}
          aria-label={t("Sessions.requestLabel", { client: row.clientName })}
        >
          {t("Sessions.request")}
        </Link>
        <Link
          className={styles.button}
          href={`/admin/bookings/${row.bookingId}/photos`}
          aria-label={t("Sessions.photosLabel", { client: row.clientName })}
        >
          {t("Sessions.photos")}
        </Link>
      </div>
    </li>
  );
}

export function EmptyNotice({ month }: { readonly month: string }) {
  const t = adminTranslator();
  return <p className={styles.empty}>{t("Sessions.empty", { month })}</p>;
}

export function ErrorNotice({
  code,
  retryHref,
}: {
  readonly code: string;
  readonly retryHref: string;
}) {
  const t = adminTranslator();
  return (
    <div className={styles.error} role="alert">
      <p>{t("Sessions.error", { code })}</p>
      <Link className={styles.button} href={retryHref}>
        {t("Sessions.retry")}
      </Link>
    </div>
  );
}
