import { SERVICE_AREA, STUDIO, type StudioSettings } from "@wcs/core";
import { hasLocale, useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Link } from "../../i18n/navigation";
import { routing } from "../../i18n/routing";
import { bookPage } from "../../site/pages";
import { instagramHref, phoneHref } from "../../site/studio-links";
import { Prose } from "../prose/prose";
import type { ContactText } from "./contact-text";
import styles from "./contact.module.css";

/** The `mailto:` link of the prints quote: the studio email with a subject in
 * the page's language (AC-020, screen 09 note 5). */
export function printsQuoteHref(email: string, subject: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}`;
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.detail}>
      <dt className={styles.label}>{label}</dt>
      <dd className={styles.value}>{children}</dd>
    </div>
  );
}

// The contact page (F-06 AC-020, AC-021, screens 09, 10): the eyebrow, the
// heading and intro of the contact file; the email, phone and Instagram from
// the studio settings (labelled placeholders while empty, links once set) and
// the service area statement from `core`; "Book a session"; and the prints
// card with "Ask for a prints quote". No other studio detail: no street
// address or ZIP code (idea decision 29).
export function Contact({
  text,
  studio = STUDIO,
}: {
  text: ContactText;
  studio?: StudioSettings;
}) {
  const t = useTranslations("Contact");
  const pages = useTranslations("Pages");
  const locale = useLocale();
  const language = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  const placeholder = (
    <span className={styles.placeholder}>{t("toBeAdded")}</span>
  );
  return (
    <div className={styles.page}>
      <p className={styles.eyebrow}>{pages("contact")}</p>
      <h1 className={styles.title}>{text.title}</h1>
      <div className={styles.intro}>
        <Prose markdown={text.intro} />
      </div>
      <div className={styles.layout}>
        <dl className={styles.card}>
          <Detail label={t("emailLabel")}>
            <a className={styles.link} href={`mailto:${studio.email}`}>
              {studio.email}
            </a>
          </Detail>
          <Detail label={t("phoneLabel")}>
            {studio.phone ? (
              <a className={styles.link} href={phoneHref(studio.phone)}>
                {studio.phone}
              </a>
            ) : (
              placeholder
            )}
          </Detail>
          <Detail label={t("instagramLabel")}>
            {studio.instagramHandle ? (
              <a
                className={styles.link}
                href={instagramHref(studio.instagramHandle)}
              >
                {t("instagramHandle", { handle: studio.instagramHandle })}
              </a>
            ) : (
              placeholder
            )}
          </Detail>
          <Detail label={t("areaLabel")}>
            {SERVICE_AREA.statement[language]}
          </Detail>
        </dl>
        <div className={styles.actions}>
          <Link
            href={bookPage.path}
            className={`${styles.button} ${styles.primary}`}
          >
            {t("book")}
          </Link>
        </div>
        <section className={styles.prints} aria-labelledby="contact-prints">
          <h2 id="contact-prints" className={styles.printsTitle}>
            {text.prints.title}
          </h2>
          <div className={styles.printsText}>
            <Prose markdown={text.prints.text} />
          </div>
          <a
            className={`${styles.button} ${styles.secondary}`}
            href={printsQuoteHref(studio.email, t("printsSubject"))}
          >
            {t("printsQuote")}
          </a>
        </section>
      </div>
    </div>
  );
}
