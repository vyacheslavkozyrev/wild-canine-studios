import type { ReferrerDetail } from "@wcs/server";
import { adminTranslator } from "../../../i18n/admin";
import {
  formatAdminDay,
  formatAdminInstantDay,
  formatDollars,
} from "../../../site/format";
import styles from "./referrals.module.css";

// The three lists of a referrer's page (F-13 AC-009, AC-010; screens 06 and
// 07), newest first as read: referred bookings, shares earned and payouts.
// A booking shows its request date, service, status and share only, never the client.

function EmptyList({ message }: { message: string }) {
  return <p className={styles.listEmpty}>{message}</p>;
}

export function ReferralLists({ detail }: { detail: ReferrerDetail }) {
  const t = adminTranslator();
  const { bookings, shares, payouts } = detail;
  const bookingOf = (id: string) =>
    bookings.find(({ booking }) => booking.id === id)?.booking;
  return (
    <>
      <section className={styles.listSection}>
        <h2 className={styles.listTitle}>
          {t("Referrals.detail.bookings.title")}
        </h2>
        {bookings.length === 0 ? (
          <EmptyList message={t("Referrals.detail.bookings.empty")} />
        ) : (
          <table className={styles.detailTable}>
            <thead>
              <tr>
                <th scope="col">
                  {t("Referrals.detail.bookings.requestedOn")}
                </th>
                <th scope="col">{t("Referrals.detail.bookings.service")}</th>
                <th scope="col">{t("Referrals.detail.bookings.status")}</th>
                <th scope="col">{t("Referrals.detail.bookings.share")}</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map(({ booking, line }) => (
                <tr key={booking.id}>
                  <td>{formatAdminInstantDay(booking.requestedAt)}</td>
                  <td>{booking.serviceName}</td>
                  <td>{t(`Referrals.detail.status.${booking.status}`)}</td>
                  <td className={styles.money}>
                    {line.kind === "earned" ? (
                      formatDollars(line.amountCents)
                    ) : (
                      <span className={styles.noShare}>
                        {line.kind === "no_share"
                          ? t("Referrals.detail.bookings.noShare")
                          : t("Referrals.detail.bookings.notEarned")}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className={styles.listSection}>
        <h2 className={styles.listTitle}>
          {t("Referrals.detail.shares.title")}
        </h2>
        {shares.length === 0 ? (
          <EmptyList message={t("Referrals.detail.shares.empty")} />
        ) : (
          <table className={styles.detailTable}>
            <thead>
              <tr>
                <th scope="col">{t("Referrals.detail.shares.booking")}</th>
                <th scope="col">{t("Referrals.detail.shares.earnedOn")}</th>
                <th scope="col">{t("Referrals.detail.shares.amount")}</th>
              </tr>
            </thead>
            <tbody>
              {shares.map((share) => {
                const booking = bookingOf(share.bookingId);
                return (
                  <tr key={share.id}>
                    <td>
                      {booking === undefined
                        ? ""
                        : `${booking.serviceName}, ${formatAdminInstantDay(booking.requestedAt)}`}
                    </td>
                    <td>{formatAdminInstantDay(share.earnedAt)}</td>
                    <td className={styles.money}>
                      {formatDollars(share.amountCents)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
      <section className={styles.listSection}>
        <h2 className={styles.listTitle}>
          {t("Referrals.detail.payouts.title")}
        </h2>
        {payouts.length === 0 ? (
          <EmptyList message={t("Referrals.detail.payouts.empty")} />
        ) : (
          <table className={styles.detailTable}>
            <thead>
              <tr>
                <th scope="col">{t("Referrals.detail.payouts.date")}</th>
                <th scope="col">{t("Referrals.detail.payouts.note")}</th>
                <th scope="col">{t("Referrals.detail.payouts.amount")}</th>
              </tr>
            </thead>
            <tbody>
              {payouts.map((payout) => (
                <tr key={payout.id}>
                  <td>{formatAdminDay(payout.paidAt)}</td>
                  <td>{payout.note ?? ""}</td>
                  <td className={styles.money}>
                    {formatDollars(payout.amountCents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
