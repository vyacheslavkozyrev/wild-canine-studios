import { SERVICE_AREA } from "@wcs/core";
import { hasLocale, useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { Link } from "../../i18n/navigation";
import { routing } from "../../i18n/routing";
import { policyPages } from "../../site/pages";
import styles from "./footer.module.css";

// The shared footer of every page (F-05 US-002, screens 01, 02, 04, 07): the
// logo on dark and the message, the service area statement from `core`, the
// email with Phone and Instagram as labelled placeholders (idea decision 25),
// and the eight policy links of the D1 list. No other studio detail (AC-008).
export function Footer() {
  const t = useTranslations();
  const locale = useLocale();
  const language = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  const email = t("Brand.email");
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div>
          <Image
            className={styles.logo}
            src="/brand/logo-on-dark.svg"
            alt={t("Brand.name")}
            width={240}
            height={69}
          />
          <p className={styles.message}>{t("Footer.message")}</p>
        </div>
        <section aria-labelledby="footer-area">
          <h2 id="footer-area" className={styles.heading}>
            {t("Footer.serviceAreaHeading")}
          </h2>
          <p className={styles.text}>{SERVICE_AREA.statement[language]}</p>
        </section>
        <section aria-labelledby="footer-contact">
          <h2 id="footer-contact" className={styles.heading}>
            {t("Footer.contactHeading")}
          </h2>
          <p className={styles.text}>
            <a className={styles.link} href={`mailto:${email}`}>
              {email}
            </a>
          </p>
          <p className={styles.contactLine}>
            <span className={styles.label}>{t("Footer.phoneLabel")}</span>{" "}
            <span className={styles.placeholder}>{t("Footer.toBeAdded")}</span>
          </p>
          <p className={styles.contactLine}>
            <span className={styles.label}>{t("Footer.instagramLabel")}</span>{" "}
            <span className={styles.placeholder}>{t("Footer.toBeAdded")}</span>
          </p>
        </section>
        <nav aria-labelledby="footer-policies">
          <h2 id="footer-policies" className={styles.heading}>
            {t("Footer.policiesHeading")}
          </h2>
          <ul className={styles.policyList}>
            {policyPages.map((page) => (
              <li key={page.id}>
                <Link href={page.path} className={styles.link}>
                  {t(page.messageKey)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
