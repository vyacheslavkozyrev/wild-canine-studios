"use client";

import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { getPathname, usePathname } from "../../i18n/navigation";
import { routing, type Locale } from "../../i18n/routing";
import { homePage, sitePages } from "../../site/pages";
import styles from "./language-switch.module.css";

// The language switch (F-05 US-004, AC-019, AC-020; screens 01, 02, 05, 09):
// "EN" and "ES" in a labelled group, the current language marked and not a
// link, the other a link to the same page in that language with the query kept.
// On an address outside the D1 list (the not-found page) it leads to the other
// language's home page, so it never lands on another not-found page.
export function LanguageSwitch() {
  return (
    // `useSearchParams` needs a Suspense boundary on statically rendered
    // pages; the fallback is the same switch without the query string.
    <Suspense fallback={<SwitchChoices search="" />}>
      <SwitchWithQuery />
    </Suspense>
  );
}

function SwitchWithQuery() {
  const search = useSearchParams().toString();
  return <SwitchChoices search={search} />;
}

function SwitchChoices({ search }: { search: string }) {
  const t = useTranslations("LanguageSwitch");
  const current = useLocale();
  const pathname = usePathname();
  // A gallery address keeps its link token (F-18 AC-018): the gallery page then answers in
  // the booking's language, the one its unlock cookie belongs to.
  const isGallery = pathname.startsWith("/gallery/");
  const isSitePage =
    isGallery || sitePages.some((page) => page.path === pathname);
  return (
    <div className={styles.switch} role="group" aria-label={t("label")}>
      {routing.locales.map((locale) =>
        locale === current ? (
          <span
            key={locale}
            className={styles.choice}
            aria-current="true"
            lang={locale}
          >
            {t(`short.${locale}`)}
          </span>
        ) : (
          <Link
            key={locale}
            className={styles.choice}
            href={switchHref(
              locale,
              isSitePage ? pathname : homePage.path,
              isSitePage ? search : "",
            )}
            hrefLang={locale}
            lang={locale}
            aria-label={t(`name.${locale}`)}
          >
            {t(`short.${locale}`)}
          </Link>
        ),
      )}
    </div>
  );
}

// The address of a page in a language: English without a prefix, Spanish
// under `/es` (F-05 D2); never `/en/…`, which only redirects (AC-018).
function switchHref(locale: Locale, path: string, search: string): string {
  const localized = getPathname({ locale, href: path });
  return search === "" ? localized : `${localized}?${search}`;
}
