import { useTranslations } from "next-intl";
import styles from "./reviews.module.css";

/** Five stars, `rating` of them filled (rounded), with a text alternative ("4 out of 5"). */
export function Stars({
  rating,
  label,
  className,
}: {
  rating: number;
  /** The text alternative; defaults to the whole rating, such as "4 out of 5". */
  label?: string;
  className?: string | undefined;
}) {
  const t = useTranslations("Reviews");
  const filled = Math.round(rating);
  return (
    <span
      className={className}
      role="img"
      aria-label={label ?? t("stars", { rating })}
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
  );
}
