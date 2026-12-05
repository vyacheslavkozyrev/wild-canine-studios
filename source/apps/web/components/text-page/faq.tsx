import { useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { bookPage } from "../../site/pages";
import { Prose } from "../prose/prose";
import type { FaqText } from "./text-page-text";
import styles from "./text-page.module.css";

/** The id of the "What to prepare" heading: `/faq#prepare` leads to it
 * (AC-017). */
export const PREPARE_ID = "prepare";

// The FAQ page (F-06 AC-016, AC-017, screens 07, 08): the eyebrow, the heading
// and the intro of the FAQ file with a link down to "What to prepare", every
// question as a level-two heading followed by its answer (all in the HTML, no
// accordion), then the "What to prepare" section and "Book a session".
export function Faq({ text }: { text: FaqText }) {
  const t = useTranslations("TextPage");
  const pages = useTranslations("Pages");
  return (
    <div className={`${styles.page} ${styles.faq}`}>
      <p className={styles.eyebrow}>{pages("faq")}</p>
      <h1 className={styles.title}>{text.title}</h1>
      <div className={styles.intro}>
        <Prose markdown={text.intro} />
      </div>
      <a href={`#${PREPARE_ID}`} className={styles.prepareLink}>
        {t("prepareLink")}
      </a>
      <div className={styles.questions}>
        {text.questions.map((question, index) => (
          <section
            key={question.title}
            className={styles.question}
            aria-labelledby={`faq-${String(index + 1)}`}
          >
            <h2 id={`faq-${String(index + 1)}`} className={styles.heading}>
              {question.title}
            </h2>
            <div className={styles.body}>
              <Prose markdown={question.text} />
            </div>
          </section>
        ))}
      </div>
      <section className={styles.prepare} aria-labelledby={PREPARE_ID}>
        <h2 id={PREPARE_ID} className={styles.prepareTitle}>
          {text.prepare.title}
        </h2>
        <div className={styles.body}>
          <Prose markdown={text.prepare.text} />
        </div>
      </section>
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
