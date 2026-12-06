import { useLocale, useTranslations } from "next-intl";
import { Prose } from "../prose/prose";
import { formatPolicyDate } from "./policy-date";
import { PolicyList } from "./policy-list";
import type { PolicyText } from "./policy-text";
import styles from "./policy.module.css";

// A policy page (F-06 AC-022, AC-024, AC-026, AC-027; screens 11–13; F-07
// AC-016): the policy list, then the published version's title as the
// level-one heading, its version and updated date in the page's language, the
// legal review banner while its review is pending (none once `reviewed`), and
// the text with its labelled placeholders and signing blanks.
export function PolicyView({ policy }: { policy: PolicyText }) {
  const t = useTranslations("Policy");
  const locale = useLocale();
  return (
    <div className={styles.page}>
      <PolicyList current={policy.id} />
      <article className={styles.text}>
        <h1 className={styles.title}>{policy.title}</h1>
        <p className={styles.version}>
          {t("versionLine", {
            version: policy.version,
            updated: formatPolicyDate(policy.updatedAt, locale),
          })}
        </p>
        {policy.underLegalReview ? (
          <div className={styles.banner}>
            <p className={styles.bannerTitle}>{t("draftTitle")}</p>
            <p>{t("draftText")}</p>
          </div>
        ) : null}
        <div className={styles.body}>
          <Prose markdown={policy.body} file={policy.file} />
        </div>
      </article>
    </div>
  );
}
