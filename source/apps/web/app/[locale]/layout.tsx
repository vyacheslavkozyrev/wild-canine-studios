import { hasLocale, NextIntlClientProvider } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Footer } from "../../components/footer/footer";
import { Header } from "../../components/header/header";
import { routing } from "../../i18n/routing";
import "../globals.css";
import styles from "./layout.module.css";

// Only `en` and `es` exist: any other first segment matches no route and gets
// the server-rendered `app/global-not-found.tsx` (F-05 AC-022).
export const dynamicParams = false;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

// The root layout of every page: the language comes from the address (F-05 D3).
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
  return (
    <html lang={locale}>
      <body className={styles.page}>
        <NextIntlClientProvider>
          <Header />
          {/* tabIndex -1: the skip link moves focus here (F-05 AC-004). */}
          <main id="main" className={styles.main} tabIndex={-1}>
            {children}
          </main>
          <Footer />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
