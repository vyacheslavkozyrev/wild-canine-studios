import { readers } from "@wcs/server";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Home } from "../../components/home/home";
import { loadHomeText } from "../../components/home/home-text";
import { routing } from "../../i18n/routing";
import { activeServices, studioSettings } from "../../site/content";
import { pageMetadata } from "../../site/metadata";
import { homePage } from "../../site/pages";
import { jsonLdText, localBusiness } from "../../site/structured-data";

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
// reader, and the active services read from the database (F-07 AC-015);
// the studio as `LocalBusiness` structured data for search (AC-037).
export default async function HomePage({ params }: HomeProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);
  const [text, photos, services, t, studio] = await Promise.all([
    loadHomeText(locale),
    readers().portfolio.featuredPhotos(),
    activeServices(),
    getTranslations({ locale }),
    studioSettings(),
  ]);
  const business = localBusiness({
    locale,
    description: t("Metadata.descriptions.home"),
    services,
    studio,
  });
  return (
    <>
      <Home
        text={text}
        photos={photos}
        services={services}
        areaStatement={studio.serviceArea.statement}
      />
      <script
        type="application/ld+json"
        // JSON-LD must be the script's raw text; `jsonLdText` escapes `<`.
        dangerouslySetInnerHTML={{ __html: jsonLdText(business) }}
      />
    </>
  );
}
