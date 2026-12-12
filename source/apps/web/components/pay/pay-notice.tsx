import { useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { homePage } from "../../site/pages";
import styles from "./pay-notice.module.css";

export type PayNoticeKind =
  | "expired"
  | "paid"
  | "not_found"
  | "unavailable"
  | "not_configured"
  | "done"
  | "cancelled";

// A state of the client's pay pages (F-16 screens 13 to 18): a card with the
// heading, the explanation and a link to the home page. It shows the first name
// and the service name and nothing else of the booking (AC-013), and no
// deadline. `email` is the studio email from the studio settings (F-06
// AC-019: never written in a file); when it cannot be read the text without it
// is shown.
export function PayNotice({
  kind,
  firstName = "",
  serviceName = "",
  email,
}: {
  kind: PayNoticeKind;
  firstName?: string;
  serviceName?: string;
  email?: string;
}) {
  const t = useTranslations("Pay");
  // A text with a gap falls back to one without it, never "Hi , your  session".
  const variant =
    kind === "paid" && (firstName.trim() === "" || serviceName.trim() === "")
      ? "textGeneric"
      : email === undefined && t.has(`states.${kind}.textNoEmail`)
        ? "textNoEmail"
        : "text";
  const key = `states.${kind}.${variant}`;
  return (
    <section className={styles.notice}>
      <div className={styles.card}>
        <h1 className={styles.title}>{t(`states.${kind}.title`)}</h1>
        <p className={styles.text}>
          {t(key, {
            name: firstName,
            service: serviceName,
            email: email ?? "",
          })}
        </p>
        <Link href={homePage.path} className={styles.homeLink}>
          {t("homeLink")}
        </Link>
      </div>
    </section>
  );
}
