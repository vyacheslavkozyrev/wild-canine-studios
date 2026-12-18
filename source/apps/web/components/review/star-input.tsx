import { useId } from "react";
import { useTranslations } from "next-intl";
import styles from "./review.module.css";

// The star rating of the review form (F-22 screens 01 to 03; AC-008, AC-021): five radio
// buttons in one group, each a 48 px star with its own text alternative ("4 out of 5
// stars"), so the rating is read and set without seeing the stars or using a pointer.
export function StarInput({
  value,
  onChange,
  describedBy,
}: {
  value: number;
  onChange: (rating: number) => void;
  describedBy?: string;
}) {
  const t = useTranslations("Review.form");
  const name = useId();
  return (
    <div className={styles.stars}>
      {[1, 2, 3, 4, 5].map((rating) => (
        <label
          key={rating}
          className={styles.star}
          data-filled={rating <= value ? "true" : "false"}
        >
          <input
            type="radio"
            name={name}
            value={rating}
            className={styles.starRadio}
            checked={value === rating}
            aria-describedby={describedBy}
            onChange={() => onChange(rating)}
          />
          <span aria-hidden="true">★</span>
          <span className={styles.visuallyHidden}>
            {t("ratingOption", { rating })}
          </span>
        </label>
      ))}
    </div>
  );
}
