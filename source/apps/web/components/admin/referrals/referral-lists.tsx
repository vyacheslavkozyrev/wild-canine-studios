import type { ReferrerDetail } from "@wcs/server";
import { useTranslations } from "next-intl";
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
  const t = useTranslations("Admin.Referrals.detail");
  const { bookings, shares, payouts } = detail;
  const bookingOf = (id: string) =>
    bookings.find(({ booking }) => booking.id === id)?.booking;
  return (
    <>
      <section className={styles.listSection}>
        <h2 className={styles.listTitle}>{t("bookings.title")}</h2>
        {bookings.length === 0 ? (
          <EmptyList message={t("bookings.empty")} />
        ) : (
          <table className={styles.detailTable}>
            <thead>
              <tr>
                <th scope="col">{t("bookings.requestedOn")}</th>
                <th scope="col">{t("bookings.service")}</th>
                <th scope="col">{t("bookings.status")}</th>
                <th scope="col">{t("bookings.share")}</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map(({ booking, line }) => (
                <tr key={booking.id}>
                  <td>{formatAdminInstantDay(booking.requestedAt)}</td>
                  <td>{booking.serviceName}</td>
                  <td>{t(`status.${booking.status}`)}</td>
                  <td className={styles.money}>
                    {line.kind === "earned" ? (
                      formatDollars(line.amountCents)
                    ) : (
                      <span className={styles.noShare}>
                        {line.kind === "no_share"
                          ? t("bookings.noShare")
                          : t("bookings.notEarned")}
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
        <h2 className={styles.listTitle}>{t("shares.title")}</h2>
        {shares.length === 0 ? (
          <EmptyList message={t("shares.empty")} />
        ) : (
          <table className={styles.detailTable}>
            <thead>
              <tr>
                <th scope="col">{t("shares.booking")}</th>
                <th scope="col">{t("shares.earnedOn")}</th>
                <th scope="col">{t("shares.amount")}</th>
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
        <h2 className={styles.listTitle}>{t("payouts.title")}</h2>
        {payouts.length === 0 ? (
          <EmptyList message={t("payouts.empty")} />
        ) : (
          <table className={styles.detailTable}>
            <thead>
              <tr>
                <th scope="col">{t("payouts.date")}</th>
                <th scope="col">{t("payouts.note")}</th>
                <th scope="col">{t("payouts.amount")}</th>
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
