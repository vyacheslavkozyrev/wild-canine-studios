import type { Service } from "@wcs/core";
import { hasLocale, useLocale, useTranslations } from "next-intl";
import { Link } from "../../i18n/navigation";
import { routing } from "../../i18n/routing";
import { formatUsd } from "../../site/format";
import { bookPage } from "../../site/pages";
import styles from "./services.module.css";

// The service cards (F-06 AC-011, screens 04, 05): every service of the
// catalog reader in its order, with its name and description in the page's
// language, its price, its minutes and photos, and "Book this session" to the
// booking page with the service in the address. The link's accessible name
// starts with its visible text and adds the service (WCAG 2.5.3, label in
// name), so a list of links read alone still says which is which and a voice
// command naming the visible text still finds it.
export function ServiceCards({ services }: { services: readonly Service[] }) {
  const t = useTranslations("Services");
  const locale = useLocale();
  const language = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  return (
    <ul className={styles.cards}>
      {services.map((service) => (
        <li key={service.id} className={styles.card}>
          <h2 className={styles.cardName}>{service.name[language]}</h2>
          <p className={styles.price}>{formatUsd(service.priceCents)}</p>
          <p className={styles.cardMeta}>
            {t("serviceMeta", {
              minutes: service.sessionMinutes,
              photos: service.photoCount,
            })}
          </p>
          <p className={styles.cardText}>{service.description[language]}</p>
          <Link
            href={{ pathname: bookPage.path, query: { service: service.id } }}
            className={`${styles.button} ${styles.secondary} ${styles.cardButton}`}
            aria-label={t("bookServiceLabel", {
              service: service.name[language],
            })}
          >
            {t("bookService")}
          </Link>
        </li>
      ))}
    </ul>
  );
}
