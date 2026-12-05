import type { Service } from "@wcs/core";
import { useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { bookPage, pageById } from "../../site/pages";
import { Prose } from "../prose/prose";
import { ServiceCards } from "./service-cards";
import { ServiceNotes } from "./service-notes";
import type { ServicesText } from "./services-text";
import styles from "./services.module.css";

// The services page (F-06 US-003, screens 04, 05): the eyebrow, the heading
// and the intro from the services file, a card for every service of the
// catalog reader, the explanation boxes, the link to the booking policies and
// "Book a session".
export function Services({
  text,
  services,
}: {
  text: ServicesText;
  services: readonly Service[];
}) {
  const t = useTranslations("Services");
  return (
    <div className={styles.page}>
      <section className={styles.intro} aria-labelledby="services-title">
        <p className={styles.eyebrow}>{t("eyebrow")}</p>
        <h1 id="services-title" className={styles.title}>
          {text.title}
        </h1>
        <div className={styles.introText}>
          <Prose markdown={text.intro} />
        </div>
      </section>
      <ServiceCards services={services} />
      <ServiceNotes notes={text.notes} />
      <div className={styles.actions}>
        <Link
          href={pageById("policies/booking").path}
          className={styles.policiesLink}
        >
          {t("policiesLink")}
        </Link>
        <Link
          href={bookPage.path}
          className={`${styles.button} ${styles.primary}`}
        >
          {t("book")}
        </Link>
      </div>
    </div>
  );
}
