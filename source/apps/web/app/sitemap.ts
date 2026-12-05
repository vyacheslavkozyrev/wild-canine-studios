import type { MetadataRoute } from "next";
import { routing } from "../i18n/routing";
import { pageAddress, pageAlternates } from "../site/metadata";
import { sitePages } from "../site/pages";

// `/sitemap.xml` (F-06 AC-038): every page of the public site in both
// languages, each with its other-language alternates. The API, the admin area
// and the client gallery are not public pages and never appear.
export default function sitemap(): MetadataRoute.Sitemap {
  return sitePages.flatMap((page) =>
    routing.locales.map((locale) => ({
      url: pageAddress(page, locale),
      alternates: { languages: pageAlternates(page) },
    })),
  );
}
