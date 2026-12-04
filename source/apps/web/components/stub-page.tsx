import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { SitePage } from "../site/pages";
import styles from "./stub-page.module.css";

// A page of the D1 list until its feature writes it (F-05 AC-024, AC-026): its
// name as the heading and a labelled "Coming soon" placeholder, nothing invented.
export function StubPage({
  page,
  children,
}: {
  page: SitePage;
  children?: ReactNode;
}) {
  const t = useTranslations();
  return (
    <section className={styles.stub}>
      <h1 className={styles.title}>{t(page.messageKey)}</h1>
      <p className={styles.placeholder}>
        <span className={styles.tag}>{t("Stub.placeholderTag")}</span>{" "}
        {t("Stub.comingSoon")}
      </p>
      {children}
    </section>
  );
}
