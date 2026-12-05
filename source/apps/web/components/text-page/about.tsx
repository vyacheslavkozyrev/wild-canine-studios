import { useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { bookPage } from "../../site/pages";
import { Prose } from "../prose/prose";
import type { AboutText } from "./text-page-text";
import styles from "./text-page.module.css";

// The About page (F-06 AC-015, screen 06): the eyebrow, the heading and the
// factual text of the about file with the labelled placeholder for the
// owner's story, then "Book a session".
export function About({ text }: { text: AboutText }) {
  const t = useTranslations("TextPage");
  const pages = useTranslations("Pages");
  return (
    <div className={`${styles.page} ${styles.about}`}>
      <p className={styles.eyebrow}>{pages("about")}</p>
      <h1 className={styles.title}>{text.title}</h1>
      <div className={styles.body}>
        <Prose markdown={text.text} />
      </div>
      <div className={styles.actions}>
        <Link
          href={bookPage.path}
          className={`${styles.button} ${styles.primary}`}
        >
          {t("book")}
        </Link>
      </div>
    </div>
  );
}
