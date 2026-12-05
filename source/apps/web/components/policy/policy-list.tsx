import { useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { policyPages, type PolicyId } from "../../site/pages";
import { PolicyRow } from "./policy-row";
import styles from "./policy.module.css";

const LABEL_ID = "policy-list-label";

// The list of the eight policies in the F-05 order (F-06 AC-026, screens 11,
// 12): a navigation labelled "Policies", the current policy marked with
// `aria-current="page"` and not a link to itself. A sticky column on desktop,
// a row scrolling sideways on a phone.
export function PolicyList({ current }: { current: PolicyId }) {
  const t = useTranslations();
  return (
    <nav className={styles.list} aria-labelledby={LABEL_ID}>
      <p id={LABEL_ID} className={styles.eyebrow}>
        {t("Policy.listLabel")}
      </p>
      <PolicyRow className={styles.items}>
        {policyPages.map((page) => (
          <li key={page.id} className={styles.item}>
            {page.id === `policies/${current}` ? (
              <span className={styles.current} aria-current="page">
                {t(page.messageKey)}
              </span>
            ) : (
              <Link href={page.path} className={styles.link}>
                {t(page.messageKey)}
              </Link>
            )}
          </li>
        ))}
      </PolicyRow>
    </nav>
  );
}
