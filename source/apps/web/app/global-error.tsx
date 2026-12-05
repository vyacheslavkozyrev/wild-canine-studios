"use client";

import { hasLocale, NextIntlClientProvider, useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { Header } from "../components/header/header";
import { NotFoundBody } from "../components/not-found-body";
import { routing } from "../i18n/routing";
import en from "../messages/en.json";
import es from "../messages/es.json";
import "./globals.css";
import styles from "./[locale]/layout.module.css";

// The error page, status 500, when the locale layout's read of the studio
// settings fails, outside `[locale]/error.tsx` (F-07 AC-020).

const messages = { en, es };

function ErrorDocument() {
  const t = useTranslations();
  return (
    <>
      <title>{t("Metadata.title", { page: t("ServerError.title") })}</title>
      <Header />
      <main id="main" className={styles.main} tabIndex={-1}>
        <NotFoundBody texts="ServerError" />
      </main>
    </>
  );
}

export default function GlobalError() {
  const { locale } = useParams<{ locale?: string }>();
  const language = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  return (
    <html lang={language}>
      <body className={styles.page}>
        <NextIntlClientProvider locale={language} messages={messages[language]}>
          <ErrorDocument />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
