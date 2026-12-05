import { useLocale, useTranslations } from "next-intl";
import type { Policy } from "../../content/policies";
import { Prose } from "../prose/prose";
import { formatPolicyDate } from "./policy-date";
import { PolicyList } from "./policy-list";
import styles from "./policy.module.css";

// A policy page (F-06 AC-022, AC-024, AC-026, AC-027; screens 11–13): the
// policy list, then the file's title as the level-one heading, its version
// and updated date in the page's language, the draft banner while the
// status is `draft` (none once `reviewed`), and the text with its labelled
// placeholders and signing blanks.
export function PolicyView({ policy }: { policy: Policy }) {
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
            updated: formatPolicyDate(policy.updated, locale),
          })}
        </p>
        {policy.status === "draft" ? (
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
