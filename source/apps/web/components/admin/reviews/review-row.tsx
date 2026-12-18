import type { AdminReviewView } from "@wcs/server";
import { adminTranslator } from "../../../i18n/admin";
import { formatAdminInstantDay } from "../../../site/format";
import { ReviewActions } from "./review-actions";
import styles from "./reviews.module.css";

// One review of the admin list (F-22 AC-022, AC-023, AC-025, AC-028, AC-030,
// screens 11 and 14): the name as shown, the stars with a text alternative,
// the date and language, the text as plain text, the disclosure pills, the
// status pill and the actions. A waiting review can be published or removed;
// a published one only removed; a removed one shows its reason and the date.
export function ReviewRow({ review }: { review: AdminReviewView }) {
  const t = adminTranslator();
  const reason =
    review.removalReason === undefined
      ? ""
      : t(`Reviews.reasons.${review.removalReason}`);
  const filled = Math.round(review.rating);
  return (
    <li className={styles.card}>
      <div className={styles.head}>
        <h3 className={styles.name}>{review.shownName}</h3>
        <span
          className={styles.stars}
          role="img"
          aria-label={t("Reviews.stars", { rating: review.rating })}
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <span
              key={n}
              aria-hidden="true"
              className={n <= filled ? styles.starOn : styles.starOff}
            >
              ★
            </span>
          ))}
        </span>
        <span className={`${styles.pill} ${styles[`status_${review.status}`]}`}>
          {review.status === "removed"
            ? t("Reviews.status.removed", { reason })
            : t(`Reviews.status.${review.status}`)}
        </span>
      </div>
      <p className={styles.meta}>
        {t("Reviews.writtenIn", {
          date: formatAdminInstantDay(review.submittedAt),
          language: t(`Reviews.languages.${review.language}`),
        })}
        {review.disclosures.map((key) => (
          <span key={key} className={`${styles.pill} ${styles.disclosure}`}>
            {t(`Reviews.disclosures.${key}`)}
          </span>
        ))}
      </p>
      <p className={styles.text}>{review.text}</p>
      {review.status === "removed" ? (
        review.removedAt !== undefined && (
          <p className={styles.note}>
            {t("Reviews.removedNote", {
              date: formatAdminInstantDay(review.removedAt),
            })}
          </p>
        )
      ) : (
        <ReviewActions
          id={review.id}
          name={review.shownName}
          summary={t("Reviews.dialogSummary", {
            name: review.shownName,
            rating: review.rating,
            date: formatAdminInstantDay(review.submittedAt),
          })}
          canPublish={review.status === "submitted"}
        />
      )}
    </li>
  );
}
