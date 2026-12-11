import { useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import styles from "./signing.module.css";

// The page of a link that cannot be used (F-15 AC-020, screen 13): one answer
// for an unknown, signed, replaced, declined, cancelled or past link, with no
// detail of which. `unavailable` is the page that could not be read at all
// (a failed read or the rate limit), told apart so a good link is not called
// dead.
export function SigningNotice({
  kind,
  email,
}: {
  kind: "closed" | "unavailable";
  email: string;
}) {
  const t = useTranslations("Signing");
  return (
    <div className={styles.notice} role="region" aria-labelledby="notice-title">
      <h1 id="notice-title" className={styles.title}>
        {t(`${kind}Title`)}
      </h1>
      <p className={styles.text}>{t(`${kind}Text`, { email })}</p>
      <Link href="/" className={styles.home}>
        {t("home")}
      </Link>
    </div>
  );
}
