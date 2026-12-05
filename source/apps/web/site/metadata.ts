import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { getPathname } from "../i18n/navigation";
import { routing, type Locale } from "../i18n/routing";
import { studioSettings } from "./content";
import type { SitePage } from "./pages";

// The apex domain serves the site (architecture.md §6 decision 24), from the
// studio settings (F-06 D8, F-07 AC-015).

/** The full address of a page in one language (`/services` → `…/es/services`). */
export function pageAddress(
  siteUrl: string,
  page: SitePage,
  locale: Locale,
): string {
  return `${siteUrl}${getPathname({ href: page.path, locale })}`;
}

/** The other-language versions of a page for search engines (F-05 AC-021). */
export function pageAlternates(
  siteUrl: string,
  page: SitePage,
): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const locale of routing.locales) {
    languages[locale] = pageAddress(siteUrl, page, locale);
  }
  languages["x-default"] = pageAddress(siteUrl, page, routing.defaultLocale);
  return languages;
}

/** Key of a page's meta description in the message files (F-06 AC-035). */
export function descriptionKey(page: SitePage): string {
  return `Metadata.descriptions.${page.id.replaceAll("/", ".")}`;
}

/**
 * Title, description, canonical link and alternates of a page (F-05 AC-021,
 * AC-024; F-06 AC-035, AC-036): "<page name> — Wild Canine Studios", the home
 * page a title naming the studio, pet photography and Buffalo Grove.
 */
export async function pageMetadata(
  page: SitePage,
  locale: string,
): Promise<Metadata> {
  if (!hasLocale(routing.locales, locale)) {
    // Rendered on demand (F-07 AC-019), the locale segment takes any value:
    // an unknown one answers 404 like any other address with no page.
    notFound();
  }
  const [t, { siteUrl }] = await Promise.all([
    getTranslations({ locale }),
    studioSettings(),
  ]);
  return {
    title:
      page.id === "home"
        ? t("Metadata.homeTitle")
        : t("Metadata.title", { page: t(page.messageKey) }),
    description: t(descriptionKey(page)),
    alternates: {
      canonical: pageAddress(siteUrl, page, locale),
      languages: pageAlternates(siteUrl, page),
    },
  };
}
