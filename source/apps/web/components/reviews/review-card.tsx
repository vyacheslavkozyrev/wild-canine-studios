import type { PublishedReviewView } from "@wcs/server";
import { useFormatter, useTranslations } from "next-intl";
import { Stars } from "./stars";
import styles from "./reviews.module.css";

// One published review (F-22 screens 08 to 10; AC-031, AC-032, AC-036, AC-038): the name
// as shown, the stars with a text alternative, the date in the page's language, the
// language label, the text as plain text and the disclosure lines. The text is a React
// text node, never Markdown or HTML, and its line breaks are kept by the stylesheet.
export function ReviewCard({ review }: { review: PublishedReviewView }) {
  const t = useTranslations("Reviews");
  const format = useFormatter();
  return (
    <li className={styles.card}>
      <div className={styles.head}>
        <h2 className={styles.name}>{review.shownName}</h2>
        <Stars rating={review.rating} className={styles.stars} />
        <time className={styles.date} dateTime={review.submittedAt}>
          {format.dateTime(new Date(review.submittedAt), {
            dateStyle: "medium",
            timeZone: "America/Chicago",
          })}
        </time>
        <span
          className={styles.language}
          role="img"
          aria-label={t(`language.${review.language}.label`)}
        >
          {t(`language.${review.language}.short`)}
        </span>
      </div>
      <p className={styles.text}>{review.text}</p>
      {review.disclosures.length > 0 && (
        <ul className={styles.disclosures}>
          {review.disclosures.map((key) => (
            <li key={key} className={styles.disclosure}>
              {t(`disclosure.${key}`)}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
