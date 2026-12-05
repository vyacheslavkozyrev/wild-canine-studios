import type { LocalizedText } from "@wcs/core";
import { hasLocale, useLocale, useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { routing } from "../../i18n/routing";
import { bookPage } from "../../site/pages";
import styles from "./home.module.css";

// "Where we shoot" (F-06 AC-010, screens 01, 02): the forest band with the
// service area statement of the studio settings (F-07 AC-015) in the page's
// language and "Book a session".
export function WhereWeShoot({ statement }: { statement: LocalizedText }) {
  const t = useTranslations("Home");
  const locale = useLocale();
  const language = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  return (
    <section
      className={`${styles.section} ${styles.last}`}
      aria-labelledby="home-where"
    >
      <div className={styles.band}>
        <div>
          <p className={`${styles.eyebrow} ${styles.bandEyebrow}`}>
            {t("whereEyebrow")}
          </p>
          <h2 id="home-where" className={styles.bandHeading}>
            {t("whereHeading")}
          </h2>
          <p className={styles.bandText}>{statement[language]}</p>
        </div>
        <Link
          href={bookPage.path}
          className={`${styles.button} ${styles.light}`}
        >
          {t("book")}
        </Link>
      </div>
    </section>
  );
}
