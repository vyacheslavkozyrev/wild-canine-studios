import type { PaymentPeriodTotals } from "@wcs/core";
import type { DashboardView } from "@wcs/server";
import Link from "next/link";
import { adminSections } from "../../../admin/sections";
import { adminTranslator } from "../../../i18n/admin";
import { formatMoney } from "./format";
import { Panel } from "./panel";
import styles from "./panels.module.css";

// The payments panel (F-23 screen 01): the two periods side by side, the
// received money per kind, the refunds and the net, and a notice for each
// restoring payment that needs a refund. The sums are `core`'s; this only
// formats them (AC-016, AC-020, AC-021).

const SESSIONS =
  adminSections.find((section) => section.id === "sessions")?.path ?? "";
const BOOKINGS =
  adminSections.find((section) => section.id === "requests")?.path ?? "";

export function PaymentsPanel({
  result,
}: {
  result: DashboardView["payments"];
}) {
  const t = adminTranslator();
  const lines = [
    ["deposits", (p: PaymentPeriodTotals) => formatMoney(p.deposit)],
    ["balances", (p: PaymentPeriodTotals) => formatMoney(p.balance)],
    ["restoring", (p: PaymentPeriodTotals) => formatMoney(p.restoring)],
    [
      "refunded",
      (p: PaymentPeriodTotals) => formatMoney(p.refundedCents, true),
    ],
    ["net", (p: PaymentPeriodTotals) => formatMoney(p.netCents)],
  ] as const;
  return (
    <Panel
      id="payments"
      title={t("Dashboard.panels.payments.title")}
      result={result}
      subline={t("Dashboard.panels.payments.subline")}
      link={{ href: SESSIONS, label: t("Dashboard.panels.payments.link") }}
    >
      {(totals) => (
        <>
          <table className={styles.payments}>
            <thead>
              <tr>
                <td />
                <th scope="col">{t("Dashboard.payments.month")}</th>
                <th scope="col">{t("Dashboard.payments.last30Days")}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map(([key, show]) => (
                <tr key={key} data-total={key === "net"}>
                  <th scope="row">{t(`Dashboard.payments.${key}`)}</th>
                  <td>{show(totals.month)}</td>
                  <td>{show(totals.last30Days)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {totals.needsRefund.length === 0 ? null : (
            <div className={styles.refund} role="status">
              <strong>
                {t("Dashboard.payments.needsRefund", {
                  count: totals.needsRefund.length,
                })}
              </strong>
              <span>{t("Dashboard.payments.needsRefundNote")}</span>
              <ul>
                {totals.needsRefund.map((row) => (
                  <li key={row.paymentId}>
                    <Link href={`${BOOKINGS}/${row.bookingId}`}>
                      {t("Dashboard.payments.openBooking")}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className={styles.footnote}>
            {t("Dashboard.panels.payments.footnote")}
          </p>
        </>
      )}
    </Panel>
  );
}
