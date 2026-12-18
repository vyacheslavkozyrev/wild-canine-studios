import type { AdminReviewList } from "@wcs/server";
import { adminTranslator } from "../../../i18n/admin";
import { MessageBand } from "../form/message-band";
import { ReviewRow } from "./review-row";
import styles from "./reviews.module.css";

const GROUPS = ["waiting", "published", "removed"] as const;

// The admin Reviews page (F-22 AC-022, screens 11 and 14): the reviews waiting
// for a check first, then the published, then the removed, each group under
// its heading with its count. `reviews` is `null` when the read failed.
export function ReviewsPage({ reviews }: { reviews: AdminReviewList | null }) {
  const t = adminTranslator();
  return (
    <>
      <div className={styles.header}>
        <h1 className={styles.title}>{t("Sections.reviews")}</h1>
        <p className={styles.lead}>{t("Reviews.lead")}</p>
      </div>
      {reviews === null ? (
        <div className={styles.message}>
          <MessageBand tone="error">{t("Reviews.unavailable")}</MessageBand>
        </div>
      ) : (
        GROUPS.map((group) => {
          const rows = reviews[group];
          const headingId = `reviews-${group}`;
          return (
            <section
              key={group}
              className={styles.group}
              aria-labelledby={headingId}
            >
              <h2 className={styles.groupTitle} id={headingId}>
                {t(`Reviews.groups.${group}`, { count: rows.length })}
              </h2>
              {rows.length === 0 ? (
                <p className={styles.empty}>{t(`Reviews.empty.${group}`)}</p>
              ) : (
                <ul className={styles.list}>
                  {rows.map((review) => (
                    <ReviewRow key={review.id} review={review} />
                  ))}
                </ul>
              )}
            </section>
          );
        })
      )}
    </>
  );
}
