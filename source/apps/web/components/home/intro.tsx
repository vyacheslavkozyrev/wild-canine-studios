import { useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { bookPage, pageById } from "../../site/pages";
import { Prose } from "../prose/prose";
import styles from "./home.module.css";

// The top of the home page (F-06 AC-006, screens 01, 02): the eyebrow, the
// level-one heading and the intro from the home file, "Book a session" and
// "See the work", both to pages of the current language.
export function Intro({
  headline,
  intro,
}: {
  headline: string;
  intro: string;
}) {
  const t = useTranslations("Home");
  return (
    <section
      className={`${styles.section} ${styles.intro}`}
      aria-labelledby="home-title"
    >
      <p className={styles.eyebrow}>{t("eyebrow")}</p>
      <h1 id="home-title" className={styles.title}>
        {headline}
      </h1>
      <div className={styles.introText}>
        <Prose markdown={intro} />
      </div>
      <div className={styles.actions}>
        <Link
          href={bookPage.path}
          className={`${styles.button} ${styles.primary}`}
        >
          {t("book")}
        </Link>
        <Link
          href={pageById("portfolio").path}
          className={`${styles.button} ${styles.secondary}`}
        >
          {t("seeWork")}
        </Link>
      </div>
    </section>
  );
}
