import type { Service } from "@wcs/core";
import { hasLocale, useLocale, useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { routing } from "../../i18n/routing";
import { formatUsd } from "../../site/format";
import { pageById } from "../../site/pages";
import styles from "./home.module.css";

// "Services" (F-06 AC-008, screens 01, 02): every active service read from
// the database (F-07) in its order, with its name, price, session length and photo count
// in the page's language, and the link to the services page. The description
// shows on desktop only (screens decision: phone cards stay compact).
export function ServicesSummary({
  services,
}: {
  services: readonly Service[];
}) {
  const t = useTranslations("Home");
  const locale = useLocale();
  const language = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  return (
    <section
      className={`${styles.section} ${styles.listing}`}
      aria-labelledby="home-services"
    >
      <div className={styles.sectionHead}>
        <p className={styles.eyebrow}>{t("servicesEyebrow")}</p>
        <h2 id="home-services" className={styles.heading}>
          {t("servicesHeading")}
        </h2>
      </div>
      <ul className={styles.services}>
        {services.map((service) => (
          <li key={service.id} className={styles.service}>
            <h3 className={styles.serviceName}>{service.name[language]}</h3>
            <p className={styles.price}>{formatUsd(service.priceCents)}</p>
            <p className={styles.serviceMeta}>
              {t("serviceMeta", {
                minutes: service.sessionMinutes,
                photos: service.photoCount,
              })}
            </p>
            <p className={styles.serviceText}>
              {service.description[language]}
            </p>
          </li>
        ))}
      </ul>
      <Link href={pageById("services").path} className={styles.moreLink}>
        {t("servicesLink")}
      </Link>
    </section>
  );
}
