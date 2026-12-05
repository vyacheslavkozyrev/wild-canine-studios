import { STUDIO } from "@wcs/core";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getPathname } from "../i18n/navigation";
import { routing, type Locale } from "../i18n/routing";
import type { SitePage } from "./pages";

// The apex domain serves the site (architecture.md §6 decision 24), from the
// studio settings (F-06 D8).
export const siteUrl = STUDIO.siteUrl;

/** The full address of a page in one language (`/services` → `…/es/services`). */
export function pageAddress(page: SitePage, locale: Locale): string {
  return `${siteUrl}${getPathname({ href: page.path, locale })}`;
}

/** The other-language versions of a page for search engines (F-05 AC-021). */
export function pageAlternates(page: SitePage): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const locale of routing.locales) {
    languages[locale] = pageAddress(page, locale);
  }
  languages["x-default"] = pageAddress(page, routing.defaultLocale);
  return languages;
}

/**
 * Title and alternates of a page (F-05 AC-021, AC-024): "<page name> — Wild
 * Canine Studios", the home page the studio name alone.
 */
export async function pageMetadata(
  page: SitePage,
  locale: string,
): Promise<Metadata> {
  const t = await getTranslations({ locale });
  const name = t(page.messageKey);
  return {
    title: page.id === "home" ? name : t("Metadata.title", { page: name }),
    alternates: { languages: pageAlternates(page) },
  };
}
