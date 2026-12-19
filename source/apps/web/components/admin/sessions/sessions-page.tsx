import type { SessionsResult } from "@wcs/server";
import { adminTranslator } from "../../../i18n/admin";
import { MonthBar, monthLabel } from "./month-bar";
import {
  DayHeading,
  EmptyNotice,
  ErrorNotice,
  SessionRow,
} from "./session-row";
import styles from "./sessions.module.css";

// The admin Sessions page (F-34 screens 01 to 04): the month bar, then each
// Chicago day with its sessions, or the empty notice, or the error notice with
// the page's own address as "Try again". `month` is the month asked for (used
// when the read failed); `current` is the current Chicago month.
export function SessionsPage({
  result,
  month,
  current,
}: {
  readonly result: SessionsResult;
  readonly month: string;
  readonly current: string;
}) {
  const t = adminTranslator();
  const view = result.ok ? result.value : null;
  return (
    <>
      <div className={styles.header}>
        <h1 className={styles.title}>{t("Sessions.title")}</h1>
        <p className={styles.lead}>{t("Sessions.subtitle")}</p>
      </div>
      {view === null ? (
        <ErrorNotice
          code={result.ok ? "failed" : result.error}
          retryHref={`/admin/sessions?month=${month}`}
        />
      ) : (
        <>
          <MonthBar
            month={view.month}
            previous={view.previous}
            next={view.next}
            current={current}
          />
          {view.days.length === 0 ? (
            <EmptyNotice month={monthLabel(view.month)} />
          ) : (
            view.days.map((day) => (
              <section key={day.date}>
                <DayHeading date={day.date} />
                <ul className={styles.rows}>
                  {day.sessions.map((row) => (
                    <SessionRow key={row.bookingId} row={row} />
                  ))}
                </ul>
              </section>
            ))
          )}
        </>
      )}
    </>
  );
}
