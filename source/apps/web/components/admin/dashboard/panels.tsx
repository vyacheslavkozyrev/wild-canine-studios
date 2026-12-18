import type { BookingStatus } from "@wcs/core";
import type { DashboardView } from "@wcs/server";
import Link from "next/link";
import { adminSections } from "../../../admin/sections";
import { adminTranslator } from "../../../i18n/admin";
import {
  formatCalendarDay,
  formatDay,
  formatMoney,
  formatSession,
} from "./format";
import { MoreLine, Panel, PanelRow, PanelRows, type TagTone } from "./panel";
import styles from "./panels.module.css";

// The panels of the admin dashboard (F-23 screens 01 to 04). Each takes the
// result of one read of `readDashboard` and only shows it: no figure is worked
// out here. The client's name is the link of a row, to its booking page or its
// Photos page; no email, address or token is ever on a row (AC-035).

const path = (id: string) => adminSections.find((s) => s.id === id)?.path ?? "";
const REQUESTS = path("requests");
const SESSIONS = path("sessions");
const REFERRALS = path("referrals");
const REVIEWS = path("reviews");

const bookingPath = (id: string) => `${REQUESTS}/${id}`;
const photosPath = (id: string) => `${REQUESTS}/${id}/photos`;

type Result<K extends keyof DashboardView> = DashboardView[K];

/** The Requests list filter of a state; a state with none opens the group. */
const STATE_FILTER: Record<BookingStatus, string> = {
  requested: "requested",
  awaiting_deposit: "awaiting_deposit",
  confirmed: "confirmed",
  in_editing: "in_progress",
  gallery_open: "in_progress",
  delivered: "in_progress",
  closed: "in_progress",
  expired: "in_progress",
  declined: "declined",
  cancelled_by_client: "cancelled",
  cancelled_by_studio: "cancelled",
};

const STATE_ORDER: readonly BookingStatus[] = [
  "requested",
  "awaiting_deposit",
  "confirmed",
  "in_editing",
  "gallery_open",
  "delivered",
  "closed",
  "expired",
  "declined",
  "cancelled_by_client",
  "cancelled_by_studio",
];

const parts = (...items: readonly (string | undefined)[]) =>
  items.filter((item) => item !== undefined && item !== "").join(" · ");

export function StatesPanel({ result }: { result: Result<"stateCounts"> }) {
  const t = adminTranslator();
  return (
    <Panel
      id="states"
      title={t("Dashboard.panels.states.title")}
      result={result}
      subline={undefined}
    >
      {(counts) => {
        const total = STATE_ORDER.reduce((sum, s) => sum + counts[s], 0);
        return (
          <>
            <p className={styles.total}>
              {t("Dashboard.panels.states.total", { count: total })}
            </p>
            <ul className={styles.states}>
              {STATE_ORDER.map((status) => (
                <li key={status}>
                  <Link
                    className={styles.state}
                    href={`${REQUESTS}?filter=${STATE_FILTER[status]}`}
                  >
                    <span>{t(`Dashboard.states.${status}`)}</span>
                    <span className={styles.stateCount}>{counts[status]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        );
      }}
    </Panel>
  );
}

export function RequestsPanel({ result }: { result: Result<"requests"> }) {
  const t = adminTranslator();
  return (
    <Panel
      id="requests"
      title={t("Dashboard.panels.requests.title")}
      result={result}
      count={(list) => list.total}
      subline={t("Dashboard.panels.requests.subline")}
      isEmpty={(list) => list.total === 0}
      emptyMessage={t("Dashboard.panels.requests.empty")}
      link={{
        href: REQUESTS,
        label: t("Dashboard.panels.requests.link"),
      }}
    >
      {(list) => (
        <>
          <PanelRows>
            {list.rows.map((row) => (
              <PanelRow
                key={row.bookingId}
                href={bookingPath(row.bookingId)}
                name={row.clientName}
                subline={parts(
                  row.serviceName,
                  t("Dashboard.rows.requested", {
                    date: formatDay(row.requestedAt),
                  }),
                )}
              />
            ))}
          </PanelRows>
          <MoreLine count={list.more} />
        </>
      )}
    </Panel>
  );
}

export function UpcomingPanel({ result }: { result: Result<"upcoming"> }) {
  const t = adminTranslator();
  return (
    <Panel
      id="upcoming"
      title={t("Dashboard.panels.upcoming.title")}
      result={result}
      count={(list) => list.total}
      subline={t("Dashboard.panels.upcoming.subline")}
      isEmpty={(list) => list.total === 0}
      emptyMessage={t("Dashboard.panels.upcoming.empty")}
      link={{ href: SESSIONS, label: t("Dashboard.panels.upcoming.link") }}
    >
      {(list) => (
        <>
          <PanelRows>
            {list.rows.map((row) => (
              <PanelRow
                key={row.bookingId}
                href={bookingPath(row.bookingId)}
                name={row.clientName}
                subline={parts(
                  formatSession(row.agreedTime),
                  row.petNames.join(", "),
                  row.serviceName,
                )}
                {...(row.signaturesMissing > 0
                  ? {
                      tag: t("Dashboard.tags.signatureMissing", {
                        count: row.signaturesMissing,
                      }),
                      tone: "warning" as TagTone,
                    }
                  : {})}
              />
            ))}
          </PanelRows>
          <MoreLine count={list.more} />
        </>
      )}
    </Panel>
  );
}

export function MissingSignaturesPanel({
  result,
}: {
  result: Result<"missingSignatures">;
}) {
  const t = adminTranslator();
  return (
    <Panel
      id="missing-signatures"
      title={t("Dashboard.panels.missingSignatures.title")}
      result={result}
      count={(list) => list.total}
      subline={t("Dashboard.panels.missingSignatures.subline")}
      isEmpty={(list) => list.total === 0}
      emptyMessage={t("Dashboard.panels.missingSignatures.empty")}
      link={{
        href: SESSIONS,
        label: t("Dashboard.panels.missingSignatures.link"),
      }}
    >
      {(list) => (
        <>
          <PanelRows>
            {list.rows.map((row) => (
              <PanelRow
                key={row.bookingId}
                href={bookingPath(row.bookingId)}
                name={row.clientName}
                subline={parts(
                  row.serviceName,
                  row.agreedTime === undefined
                    ? undefined
                    : t("Dashboard.rows.session", {
                        date: formatDay(row.agreedTime),
                      }),
                )}
                tag={t("Dashboard.tags.missing", { count: row.missing })}
                tone="warning"
              />
            ))}
          </PanelRows>
          <MoreLine count={list.more} />
        </>
      )}
    </Panel>
  );
}

export function ToDeliverPanel({ result }: { result: Result<"toDeliver"> }) {
  const t = adminTranslator();
  return (
    <Panel
      id="to-deliver"
      title={t("Dashboard.panels.toDeliver.title")}
      result={result}
      count={(list) => list.total}
      subline={t("Dashboard.panels.toDeliver.subline")}
      isEmpty={(list) => list.total === 0}
      emptyMessage={t("Dashboard.panels.toDeliver.empty")}
      link={{ href: SESSIONS, label: t("Dashboard.panels.toDeliver.link") }}
    >
      {(list) => (
        <>
          <PanelRows>
            {list.rows.map((row) => (
              <PanelRow
                key={row.bookingId}
                href={photosPath(row.bookingId)}
                name={row.clientName}
                subline={parts(
                  row.serviceName,
                  row.dueDate === undefined
                    ? t("Dashboard.rows.noDue")
                    : t("Dashboard.rows.due", {
                        date: formatCalendarDay(row.dueDate),
                      }),
                )}
                {...(row.overdue
                  ? {
                      tag: t("Dashboard.tags.overdue"),
                      tone: "error" as TagTone,
                    }
                  : row.dueSoon
                    ? {
                        tag: t("Dashboard.tags.dueSoon"),
                        tone: "warning" as TagTone,
                      }
                    : {})}
              />
            ))}
          </PanelRows>
          <MoreLine count={list.more} />
        </>
      )}
    </Panel>
  );
}

export function WaitingPanel({ result }: { result: Result<"waiting"> }) {
  const t = adminTranslator();
  return (
    <Panel
      id="waiting"
      title={t("Dashboard.panels.waiting.title")}
      result={result}
      count={(list) => list.total}
      subline={t("Dashboard.panels.waiting.subline")}
      isEmpty={(list) => list.total === 0}
      emptyMessage={t("Dashboard.panels.waiting.empty")}
      link={{ href: SESSIONS, label: t("Dashboard.panels.waiting.link") }}
    >
      {(list) => (
        <>
          <PanelRows>
            {list.rows.map((row) => (
              <PanelRow
                key={row.bookingId}
                href={photosPath(row.bookingId)}
                name={row.clientName}
                subline={t("Dashboard.rows.published", {
                  days: row.daysSincePublished,
                })}
                tag={
                  row.stage === "awaiting_payment"
                    ? t("Dashboard.tags.awaitingPayment")
                    : t("Dashboard.tags.selecting")
                }
              />
            ))}
          </PanelRows>
          <MoreLine count={list.more} />
        </>
      )}
    </Panel>
  );
}

export function ReferralsPanel({ result }: { result: Result<"referrals"> }) {
  const t = adminTranslator();
  return (
    <Panel
      id="referrals"
      title={t("Dashboard.panels.referrals.title")}
      result={result}
      figure={(owed) => formatMoney(owed.totalOwedCents)}
      subline={t("Dashboard.panels.referrals.subline")}
      isEmpty={(owed) => owed.rows.length === 0}
      emptyMessage={t("Dashboard.panels.referrals.empty")}
      link={{ href: REFERRALS, label: t("Dashboard.panels.referrals.link") }}
    >
      {(owed) => (
        <>
          <PanelRows>
            {owed.shown.map((row) => (
              <PanelRow
                key={row.referrerId}
                href={`${REFERRALS}/${row.referrerId}`}
                name={row.name}
                tag={formatMoney(row.owedCents)}
              />
            ))}
          </PanelRows>
          <MoreLine count={owed.more} />
        </>
      )}
    </Panel>
  );
}

export function ReviewsPanel({ result }: { result: Result<"reviewsWaiting"> }) {
  const t = adminTranslator();
  return (
    <Panel
      id="reviews"
      title={t("Dashboard.panels.reviews.title")}
      result={result}
      count={(waiting) => waiting}
      subline={t("Dashboard.panels.reviews.subline")}
      isEmpty={(waiting) => waiting === 0}
      emptyMessage={t("Dashboard.panels.reviews.empty")}
      link={{ href: REVIEWS, label: t("Dashboard.panels.reviews.link") }}
    >
      {(waiting) => (
        <p className={styles.bigFigure}>
          {t("Dashboard.panels.reviews.waiting", { count: waiting })}
        </p>
      )}
    </Panel>
  );
}

function reminderText(
  t: ReturnType<typeof adminTranslator>,
  reminder: "sent" | "failed" | "not_yet_due",
): string {
  return reminder === "sent"
    ? t("Dashboard.rows.reminderSent")
    : reminder === "failed"
      ? t("Dashboard.rows.reminderFailed")
      : t("Dashboard.rows.reminderNotYetDue");
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function ClosingPanel({
  result,
}: {
  result: Result<"galleriesClosing">;
}) {
  const t = adminTranslator();
  return (
    <Panel
      id="closing"
      title={t("Dashboard.panels.closing.title")}
      result={result}
      count={(list) => list.total}
      subline={t("Dashboard.panels.closing.subline")}
      isEmpty={(list) => list.total === 0}
      emptyMessage={t("Dashboard.panels.closing.empty")}
      link={{ href: SESSIONS, label: t("Dashboard.panels.closing.link") }}
    >
      {(list) => (
        <>
          <PanelRows>
            {list.rows.map((row) => (
              <PanelRow
                key={row.bookingId}
                href={photosPath(row.bookingId)}
                name={row.clientName}
                subline={parts(
                  row.delivered
                    ? t("Dashboard.rows.delivered")
                    : t("Dashboard.rows.notDelivered"),
                  reminderText(t, row.reminder),
                )}
                tag={t("Dashboard.tags.closes", {
                  date: formatDay(row.closesAt),
                })}
                tone="warning"
              />
            ))}
          </PanelRows>
          <MoreLine count={list.more} />
        </>
      )}
    </Panel>
  );
}

export function DeletingPanel({
  result,
}: {
  result: Result<"photosBeingDeleted">;
}) {
  const t = adminTranslator();
  return (
    <Panel
      id="deleting"
      title={t("Dashboard.panels.deleting.title")}
      result={result}
      count={(list) => list.total}
      subline={t("Dashboard.panels.deleting.subline")}
      isEmpty={(list) => list.total === 0}
      emptyMessage={t("Dashboard.panels.deleting.empty")}
      link={{ href: SESSIONS, label: t("Dashboard.panels.deleting.link") }}
    >
      {(list) => (
        <>
          <PanelRows>
            {list.rows.map((row) => (
              <PanelRow
                key={row.bookingId}
                href={photosPath(row.bookingId)}
                name={row.clientName}
                subline={capital(reminderText(t, row.reminder))}
                tag={t("Dashboard.tags.deletes", {
                  date: formatDay(row.deleteAfter),
                })}
                tone="warning"
              />
            ))}
          </PanelRows>
          <MoreLine count={list.more} />
        </>
      )}
    </Panel>
  );
}
