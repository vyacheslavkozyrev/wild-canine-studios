import type { BookingDetail, BookingAction } from "@wcs/server";
import { adminTranslator } from "../../../i18n/admin";
import {
  formatAdminDateTime,
  formatAdminInstantFull,
  formatDollars,
} from "../../../site/format";
import { ApprovePanel } from "./approve-panel";
import { CancelDialog } from "./cancel-dialog";
import { DeclinePanel } from "./decline-panel";
import { ResendPayLink } from "./resend-pay-link";
import styles from "./bookings.module.css";

// The read side of one request's money and decisions (F-16 AC-003 to AC-006,
// screens 02, 07, 08, 11): the terms, the payments table, the notices and the
// action area showing only what the state allows. The panels of the actions
// are client components; an action whose panel is not built yet has a
// container here and no button.

type Translator = ReturnType<typeof adminTranslator>;

/** The terms line: service, price, deposit and the referral code and rate. */
export function termsLine(t: Translator, detail: BookingDetail): string {
  const { booking } = detail;
  const { referral } = booking;
  let line = t("Bookings.detail.terms", {
    service: booking.serviceName,
    price: formatDollars(booking.terms.priceCents),
    deposit: formatDollars(booking.terms.depositCents),
  });
  if (referral !== undefined) {
    line +=
      referral.code === undefined
        ? t("Bookings.detail.termsReferral", {
            percent: referral.discountPercent,
          })
        : t("Bookings.detail.termsReferralCode", {
            code: referral.code,
            percent: referral.discountPercent,
          });
  }
  return line;
}

/** The notices the server knows: a refund that Stripe refused. */
export function Notices({ detail }: { detail: BookingDetail }) {
  const t = adminTranslator();
  const refunds = detail.payments
    .filter((p) => p.kind === "refund")
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const failed =
    detail.booking.status === "confirmed" &&
    refunds[refunds.length - 1]?.status === "failed";
  return (
    <div className={styles.notices}>
      {failed ? (
        <div className={styles.warn} role="alert">
          <p className={styles.warnTitle}>
            {t("Bookings.state.refundFailedTitle")}
          </p>
          <p>{t("Bookings.state.refundFailedText")}</p>
        </div>
      ) : null}
    </div>
  );
}

/** The container a later task fills with the panel of one action. */
function Slot({ action }: { action: BookingAction }) {
  return <div className={styles.slot} data-action={action} />;
}

export function ActionArea({
  detail,
  now,
  paymentsConfigured,
}: {
  detail: BookingDetail;
  /** The instant the page was read (the base of the approve deadline). */
  now: string;
  paymentsConfigured: boolean;
}) {
  const t = adminTranslator();
  const { booking, actions, signers } = detail;
  if (actions.length === 0) return null;
  const enabled = actions.filter((a) => a.enabled).map((a) => a.action);
  const approve = actions.find((a) => a.action === "approve");
  const clientName = booking.client.name.split(" ")[0] ?? booking.client.name;
  const otherMissing = signers.some(
    (s) => s.role !== "client" && s.release === undefined,
  );
  const failedRefund = detail.payments.some(
    (p) => p.kind === "refund" && p.status === "failed",
  );
  const cancelling = actions.some((a) => a.action === "cancelByClient");
  const title = cancelling
    ? t("Bookings.state.cancel")
    : booking.status === "awaiting_deposit"
      ? t("Bookings.state.deposit")
      : t("Bookings.state.decision");
  return (
    <section
      className={styles.actions}
      aria-label={t("Bookings.state.actionsLabel")}
    >
      <h2 className={styles.sectionTitle}>{title}</h2>
      {booking.status === "awaiting_deposit" &&
      booking.depositDeadline !== undefined ? (
        <p>
          {t("Bookings.state.depositDue", {
            amount: formatDollars(booking.terms.depositCents),
            date: formatAdminInstantFull(booking.depositDeadline),
          })}
        </p>
      ) : null}
      {approve === undefined ? null : approve.enabled ? (
        <div className={styles.slot} data-action="approve">
          <ApprovePanel
            bookingId={booking.id}
            {...(booking.holidaySlot !== undefined && {
              holidaySlot: booking.holidaySlot,
            })}
            {...(booking.preferredChoices[0] !== undefined && {
              firstChoice: booking.preferredChoices[0],
            })}
            depositCents={booking.terms.depositCents}
            depositWaitHours={detail.depositWaitHours}
            now={now}
            paymentsConfigured={paymentsConfigured}
          />
        </div>
      ) : (
        <div className={styles.approveOff}>
          <button
            type="button"
            className={styles.disabled}
            disabled
            aria-describedby="approve-reason"
          >
            {t("Bookings.state.approve")}
          </button>
          <p id="approve-reason" className={styles.reason}>
            {t("Bookings.state.approveMissing", { name: clientName })}
          </p>
        </div>
      )}
      {enabled
        .filter((action) => action !== "approve")
        .map((action) =>
          action === "decline" ? (
            <div key={action} className={styles.slot} data-action={action}>
              <DeclinePanel bookingId={booking.id} />
            </div>
          ) : action === "resendPayLink" ? (
            <div key={action} className={styles.slot} data-action={action}>
              <ResendPayLink
                bookingId={booking.id}
                paymentsConfigured={paymentsConfigured}
              />
            </div>
          ) : action === "cancelByClient" || action === "cancelByStudio" ? (
            <div key={action} className={styles.slot} data-action={action}>
              <CancelDialog
                kind={action === "cancelByClient" ? "client" : "studio"}
                bookingId={booking.id}
                depositLabel={formatDollars(booking.terms.depositCents)}
                retry={failedRefund}
                paymentsConfigured={paymentsConfigured}
              />
            </div>
          ) : (
            <Slot key={action} action={action} />
          ),
        )}
      {cancelling ? (
        <p className={styles.muted}>{t("Bookings.state.cancelHint")}</p>
      ) : null}
      {approve !== undefined && otherMissing ? (
        <p className={styles.muted}>{t("Bookings.state.otherAdultNote")}</p>
      ) : null}
    </section>
  );
}

export function PaymentsTable({ detail }: { detail: BookingDetail }) {
  const t = adminTranslator();
  const rows = [...detail.payments].sort(
    (a, b) => Date.parse(a.at) - Date.parse(b.at),
  );
  return (
    <section className={styles.payments}>
      <h2 className={styles.sectionTitle}>{t("Bookings.payments.title")}</h2>
      {rows.length === 0 ? (
        <p className={styles.muted}>{t("Bookings.payments.none")}</p>
      ) : (
        <div className={styles.paymentsScroll}>
          <table className={styles.paymentsTable}>
            <thead>
              <tr>
                {(["kind", "amount", "status", "time", "stripe"] as const).map(
                  (column) => (
                    <th key={column} scope="col">
                      {t(`Bookings.payments.columns.${column}`)}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((payment) => (
                <tr key={payment.id}>
                  <td>{t(`Bookings.payments.kind.${payment.kind}`)}</td>
                  <td>{formatDollars(payment.amountCents)}</td>
                  <td>
                    {t(
                      `Bookings.payments.status.${
                        payment.status === "succeeded" &&
                        payment.kind === "refund"
                          ? "refunded"
                          : payment.status
                      }`,
                    )}
                  </td>
                  <td>{formatAdminDateTime(payment.at)}</td>
                  <td>{payment.reference ?? t("Bookings.noDeposit")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
