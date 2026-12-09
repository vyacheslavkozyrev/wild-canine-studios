import type { ReferrerDetail } from "@wcs/server";
import { adminTranslator } from "../../../i18n/admin";
import { formatDollars } from "../../../site/format";
import { LeaveLink } from "../form/unsaved-changes";
import { PayoutForm } from "./payout-form";
import { ReferralLists } from "./referral-lists";
import { ReferrerForm } from "./referrer-form";
import styles from "./referrals.module.css";

// A referrer's page (F-13 AC-009, AC-010, AC-014; screens 06 and 07): the
// name and status, the totals, the form filled with the stored values, then
// the lists.

export function ReferrerPage({
  detail,
  added,
  today,
}: {
  detail: ReferrerDetail;
  added: boolean;
  /** Today's date in Chicago time, the payout form's default date. */
  today: string;
}) {
  const t = adminTranslator();
  const { referrer, summary } = detail;
  const totals = [
    ["earned", summary.earnedCents],
    ["paid", summary.paidCents],
    ["owed", summary.owedCents],
  ] as const;
  return (
    <>
      <nav aria-label={t("Referrals.breadcrumb")} className={styles.breadcrumb}>
        <LeaveLink href="/admin/referrals">
          {t("Referrals.listTitle")}
        </LeaveLink>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{referrer.name}</span>
      </nav>
      <div className={styles.nameLine}>
        <h1 className={styles.title}>{referrer.name}</h1>
        <span
          className={`${styles.tag} ${referrer.active ? styles.active : styles.off}`}
        >
          {referrer.active
            ? t("Referrals.status.active")
            : t("Referrals.status.off")}
        </span>
      </div>
      <dl className={styles.totals} aria-label={t("Referrals.detail.totals")}>
        {totals.map(([key, cents]) => (
          <div key={key} className={styles.totalCard}>
            <dt>{t(`Referrals.columns.${key}`)}</dt>
            <dd>{formatDollars(cents)}</dd>
          </div>
        ))}
      </dl>
      <ReferrerForm referrer={referrer} label={referrer.name} added={added} />
      <PayoutForm
        referrerId={referrer.id}
        owedCents={summary.owedCents}
        today={today}
      />
      <ReferralLists detail={detail} />
    </>
  );
}
