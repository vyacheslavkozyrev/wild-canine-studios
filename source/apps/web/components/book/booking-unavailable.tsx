import { useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { bookPage } from "../../site/pages";
import styles from "./book-page.module.css";

// The error that takes the place of the form when the services or the slots
// cannot be read (F-14 AC-004, screen 11): a retry that opens the same address
// again, which reads again, and the studio email when it is known.
export function BookingUnavailable({
  email,
  serviceId,
}: {
  email?: string;
  serviceId?: string;
}) {
  const t = useTranslations("Booking");
  return (
    <div role="alert" className={styles.unavailable}>
      <p className={styles.unavailableTitle}>
        <span aria-hidden="true">⚠ </span>
        {t("unavailableTitle")}
      </p>
      <p className={styles.unavailableText}>{t("unavailableText")}</p>
      <Link
        href={{
          pathname: bookPage.path,
          ...(serviceId !== undefined && { query: { service: serviceId } }),
        }}
        className={styles.retry}
      >
        {t("retry")}
      </Link>
      {email !== undefined && (
        <p className={styles.unavailableText}>
          {t.rich("unavailableEmail", {
            email,
            link: (chunks) => <a href={`mailto:${email}`}>{chunks}</a>,
          })}
        </p>
      )}
    </div>
  );
}
