import { useTranslations } from "next-intl";
import { Link } from "../i18n/navigation";
import { homePage } from "../site/pages";
import styles from "./not-found-body.module.css";

// The body of the not-found page (F-05 AC-022, screen 09): "Error 404", the
// heading, one line and a link to the home page of the current language. The
// error page shows the same body with its own texts (F-07 AC-020).
export function NotFoundBody({
  texts = "NotFound",
}: {
  texts?: "NotFound" | "ServerError";
}) {
  const t = useTranslations(texts);
  return (
    <section className={styles.notFound}>
      <p className={styles.tag}>{t("tag")}</p>
      <h1>{t("title")}</h1>
      <p className={styles.text}>{t("text")}</p>
      <Link href={homePage.path} className={styles.homeLink}>
        {t("homeLink")}
      </Link>
    </section>
  );
}
