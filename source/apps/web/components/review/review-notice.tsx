import { useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { homePage } from "../../site/pages";
import styles from "./review.module.css";

export type ReviewNoticeKind =
  "received" | "invalid" | "closed" | "unavailable";

// A state of the review page without a form (F-22 screens 04, 05 and 06): a card with the
// heading, the explanation and the links. An invalid, replaced or unknown link shows the
// same card (AC-009) and none of them says anything of a booking. `email` is the studio
// email from the studio settings; without it the text without the address is shown.
export function ReviewNotice({
  kind,
  email,
}: {
  kind: ReviewNoticeKind;
  email?: string;
}) {
  const t = useTranslations("Review.notices");
  const lines = ["text", "text2"].flatMap((line) => {
    const key =
      email === undefined && t.has(`${kind}.${line}NoEmail`)
        ? `${kind}.${line}NoEmail`
        : `${kind}.${line}`;
    return t.has(key) ? [{ line, key }] : [];
  });
  return (
    <section className={styles.page}>
      <div className={styles.card}>
        {kind === "received" && (
          <span className={styles.check} aria-hidden="true">
            ✓
          </span>
        )}
        <h1 className={styles.title}>{t(`${kind}.title`)}</h1>
        {lines.map(({ line, key }) => (
          <p key={line} className={styles.text}>
            {t(key, { email: email ?? "" })}
          </p>
        ))}
        <div className={styles.actions}>
          {kind === "received" ? (
            <>
              <Link href="/reviews" className={styles.button}>
                {t("received.reviewsLink")}
              </Link>
              <Link href="/policies/reviews" className={styles.textLink}>
                {t("received.policyLink")}
              </Link>
            </>
          ) : (
            <Link href={homePage.path} className={styles.button}>
              {t("homeLink")}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
