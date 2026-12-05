import { readers } from "@wcs/server";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Home } from "../../components/home/home";
import { loadHomeText } from "../../components/home/home-text";
import { routing } from "../../i18n/routing";
import { pageMetadata } from "../../site/metadata";
import { homePage } from "../../site/pages";
import { jsonLdText, localBusiness } from "../../site/structured-data";

// Prerendered when the site is built (F-06 AC-029): the build fails if the
// page ever reads the request, so its content files are never read per visit.
export const dynamic = "error";

interface HomeProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({
  params,
}: HomeProps): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata(homePage, locale);
}

// The home page (F-06 US-002): its text from `content/<locale>/home.md` with
// the amounts and periods of the catalog, the best photos of the portfolio
// reader and the services of the catalog reader, read when the page is built;
// the studio as `LocalBusiness` structured data for search (AC-037).
export default async function HomePage({ params }: HomeProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);
  const { catalog, portfolio } = readers();
  const [text, photos, services, t] = await Promise.all([
    loadHomeText(locale, catalog),
    portfolio.featuredPhotos(),
    catalog.activeServices(),
    getTranslations({ locale }),
  ]);
  const business = localBusiness({
    locale,
    description: t("Metadata.descriptions.home"),
    services,
  });
  return (
    <>
      <Home text={text} photos={photos} services={services} />
      <script
        type="application/ld+json"
        // JSON-LD must be the script's raw text; `jsonLdText` escapes `<`.
        dangerouslySetInnerHTML={{ __html: jsonLdText(business) }}
      />
    </>
  );
}
