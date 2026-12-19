import Link from "next/link";
import { adminTranslator } from "../../../i18n/admin";
import styles from "./sessions.module.css";

// The month bar of the Sessions page (F-34 screens 01, 02 and 04): the month
// and year as the heading, Previous and Next, and Today only while another
// month than the current one is shown (AC-014, AC-015).

const monthName = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "March 2027" for a `YYYY-MM` month. */
export function monthLabel(month: string): string {
  return monthName.format(new Date(`${month}-01T00:00:00Z`));
}

export interface MonthBarProps {
  readonly month: string;
  readonly previous: string;
  readonly next: string;
  /** The current Chicago month; Today is hidden while it is shown. */
  readonly current: string;
}

export function MonthBar({ month, previous, next, current }: MonthBarProps) {
  const t = adminTranslator();
  return (
    <div className={styles.monthBar}>
      <h2 className={styles.month}>{monthLabel(month)}</h2>
      <nav className={styles.monthLinks} aria-label={t("Sessions.monthNav")}>
        <Link
          className={styles.button}
          href={`/admin/sessions?month=${previous}`}
          aria-label={t("Sessions.previousLabel", {
            month: monthLabel(previous),
          })}
        >
          {t("Sessions.previous")}
        </Link>
        <Link
          className={styles.button}
          href={`/admin/sessions?month=${next}`}
          aria-label={t("Sessions.nextLabel", { month: monthLabel(next) })}
        >
          {t("Sessions.next")}
        </Link>
        {month === current ? null : (
          <Link
            className={styles.today}
            href="/admin/sessions"
            aria-label={t("Sessions.todayLabel")}
          >
            {t("Sessions.today")}
          </Link>
        )}
      </nav>
    </div>
  );
}
