import type { StudioSettingsDocument } from "@wcs/core";
import { hasLocale, useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { Link } from "../../i18n/navigation";
import { routing } from "../../i18n/routing";
import { policyPages } from "../../site/pages";
import { instagramHref, phoneHref } from "../../site/studio-links";
import styles from "./footer.module.css";

// The shared footer of every page (F-05 US-002, screens 01, 02, 04, 07): the
// logo on dark and the message, the service area statement, the
// email, Phone and Instagram from the studio settings (F-06 D8: labelled
// placeholders while empty, idea decision 25; links once set, screen 10), and
// the eight policy links of the D1 list. No other studio detail (AC-008).
export function Footer({ studio }: { studio: StudioSettingsDocument }) {
  const t = useTranslations();
  const locale = useLocale();
  const language = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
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
          <p className={styles.text}>
            {studio.serviceArea.statement[language]}
          </p>
        </section>
        <section aria-labelledby="footer-contact">
          <h2 id="footer-contact" className={styles.heading}>
            {t("Footer.contactHeading")}
          </h2>
          <p className={styles.text}>
            <a className={styles.link} href={`mailto:${studio.email}`}>
              {studio.email}
            </a>
          </p>
          <p className={styles.contactLine}>
            <span className={styles.label}>{t("Footer.phoneLabel")}</span>{" "}
            {studio.phone ? (
              <a className={styles.link} href={phoneHref(studio.phone)}>
                {studio.phone}
              </a>
            ) : (
              <span className={styles.placeholder}>
                {t("Footer.toBeAdded")}
              </span>
            )}
          </p>
          <p className={styles.contactLine}>
            <span className={styles.label}>{t("Footer.instagramLabel")}</span>{" "}
            {studio.instagramHandle ? (
              <a
                className={styles.link}
                href={instagramHref(studio.instagramHandle)}
              >
                {t("Footer.instagramHandle", {
                  handle: studio.instagramHandle,
                })}
              </a>
            ) : (
              <span className={styles.placeholder}>
                {t("Footer.toBeAdded")}
              </span>
            )}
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
