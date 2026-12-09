import type { ReferrerOverview } from "@wcs/server";
import Link from "next/link";
import { adminTranslator } from "../../../i18n/admin";
import { formatDollars } from "../../../site/format";
import styles from "./referrals.module.css";

// The referrers in name order (F-13 AC-008, screen 01): a table from 1024 px,
// each row a card below; the name opens the referrer's page. Status is text.

export function ReferralsList({
  referrers,
  labelledBy,
}: {
  referrers: readonly ReferrerOverview[];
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
                "name",
                "code",
                "share",
                "status",
                "earned",
                "paid",
                "owed",
              ] as const
            ).map((column) => (
              <th key={column} scope="col">
                {t(`Referrals.columns.${column}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {referrers.map(({ referrer, summary }) => (
            <tr key={referrer.id} className={styles.row}>
              <th scope="row" className={styles.name}>
                <Link href={`/admin/referrals/${referrer.id}`}>
                  {referrer.name}
                </Link>
              </th>
              <td className={styles.code}>{referrer.code}</td>
              <td className={styles.share}>
                <span className={styles.label}>
                  {t("Referrals.columns.share")}
                </span>
                {`${referrer.sharePercent}%`}
              </td>
              <td className={styles.status}>
                <span
                  className={`${styles.tag} ${referrer.active ? styles.active : styles.off}`}
                >
                  {referrer.active
                    ? t("Referrals.status.active")
                    : t("Referrals.status.off")}
                </span>
              </td>
              <td className={styles.amount}>
                <span className={styles.label}>
                  {t("Referrals.columns.earned")}
                </span>
                {formatDollars(summary.earnedCents)}
              </td>
              <td className={styles.amount}>
                <span className={styles.label}>
                  {t("Referrals.columns.paid")}
                </span>
                {formatDollars(summary.paidCents)}
              </td>
              <td className={`${styles.amount} ${styles.owed}`}>
                <span className={styles.label}>
                  {t("Referrals.columns.owed")}
                </span>
                {formatDollars(summary.owedCents)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.note}>{t("Referrals.note")}</p>
    </>
  );
}
