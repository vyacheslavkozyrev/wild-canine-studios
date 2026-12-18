import type { PublishedReviews } from "@wcs/server";
import { useFormatter, useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { pageById } from "../../site/pages";
import { ReviewCard } from "./review-card";
import { Stars } from "./stars";
import styles from "./reviews.module.css";

const policyPath = pageById("policies/reviews").path;

// The public Reviews page (F-22 screens 08 to 10; AC-031 to AC-036): the average and the
// count above the list only when a review is published, the policy statement and link,
// the cards, and the empty state that names no sample review.
export function ReviewList({ reviews }: { reviews: PublishedReviews }) {
  const t = useTranslations("Reviews");
  const format = useFormatter();
  const { average, count } = reviews;
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t("title")}</h1>
      <p className={styles.lead}>{t("lead")}</p>
      {average === undefined ? (
        <section className={styles.empty}>
          <h2 className={styles.emptyTitle}>{t("empty.title")}</h2>
          <p className={styles.emptyText}>{t("empty.text")}</p>
          <Link href={policyPath} className={styles.link}>
            {t("policyLink")}
          </Link>
        </section>
      ) : (
        <>
          <section className={styles.summary}>
            <div className={styles.average}>
              <span className={styles.averageNumber}>
                {format.number(average, {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
              </span>
              <Stars
                rating={average}
                label={t("stars", {
                  rating: format.number(average, {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  }),
                })}
                className={styles.averageStars}
              />
              <span className={styles.count}>{t("count", { count })}</span>
            </div>
            <div className={styles.policy}>
              <p className={styles.policyText}>{t("policyStatement")}</p>
              <Link href={policyPath} className={styles.link}>
                {t("policyLink")}
              </Link>
            </div>
          </section>
          <ul className={styles.list} aria-label={t("listLabel")}>
            {reviews.reviews.map((review) => (
              <ReviewCard
                key={`${review.submittedAt}-${review.shownName}`}
                review={review}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
