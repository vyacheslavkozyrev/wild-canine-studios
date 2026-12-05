import type { MetadataRoute } from "next";
import { routing } from "../i18n/routing";
import { pageAddress, pageAlternates } from "../site/metadata";
import { sitePages } from "../site/pages";
import { studioSettings } from "../site/content";

// `/sitemap.xml` (F-06 AC-038): every page of the public site in both
// languages, each with its other-language alternates. The API, the admin area
// and the client gallery are not public pages and never appear.
export const dynamic = "force-dynamic"; // reads the database (F-07 AC-019)

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { siteUrl } = await studioSettings();
  return sitePages.flatMap((page) =>
    routing.locales.map((locale) => ({
      url: pageAddress(siteUrl, page, locale),
      alternates: { languages: pageAlternates(siteUrl, page) },
    })),
  );
}
