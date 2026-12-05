import { hasLocale, NextIntlClientProvider } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Footer } from "../../components/footer/footer";
import { Header } from "../../components/header/header";
import { routing } from "../../i18n/routing";
import { studioSettings } from "../../site/content";
import "../globals.css";
import styles from "./layout.module.css";

// Every page is rendered on its first request and cached with the tags of its
// reads (F-07 AC-019): no path is built ahead, so `next build` reads no
// database. The layout refuses any language but `en` and `es` (F-05 AC-022).
export function generateStaticParams() {
  return [];
}

// The root layout of every page: the language comes from the address (F-05 D3);
// a failed read of the footer's studio settings reaches `global-error.tsx`.
export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);
  const studio = await studioSettings();
  return (
    <html lang={locale}>
      <body className={styles.page}>
        <NextIntlClientProvider>
          <Header />
          {/* tabIndex -1: the skip link moves focus here (F-05 AC-004). */}
          <main id="main" className={styles.main} tabIndex={-1}>
            {children}
          </main>
          <Footer studio={studio} />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
