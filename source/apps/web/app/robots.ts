import type { MetadataRoute } from "next";
import { routing } from "../i18n/routing";
import { studioSettings } from "../site/content";

// The areas search engines must not visit (F-06 AC-039, F-08 AC-012): the HTTP
// API, the admin API by name, and the admin area and the client gallery in
// every language's address.
const privatePaths = ["/admin", "/gallery"];

function disallowed(): string[] {
  const prefixes = routing.locales
    .filter((locale) => locale !== routing.defaultLocale)
    .map((locale) => `/${locale}`);
  return [
    "/api/",
    "/api/admin",
    ...privatePaths,
    ...prefixes.flatMap((prefix) =>
      privatePaths.map((path) => `${prefix}${path}`),
    ),
  ];
}

// `/robots.txt` (F-06 AC-039): the public site is open to every crawler, the
// private areas are not, and the sitemap is named by its absolute address.
export const dynamic = "force-dynamic"; // reads the database (F-07 AC-019)

export default async function robots(): Promise<MetadataRoute.Robots> {
  const { siteUrl } = await studioSettings();
  return {
    rules: { userAgent: "*", allow: "/", disallow: disallowed() },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
