import { readers } from "@wcs/server";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { Home } from "../../components/home/home";
import { loadHomeText } from "../../components/home/home-text";
import { pageMetadata } from "../../site/metadata";
import { homePage } from "../../site/pages";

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
// reader and the services of the catalog reader, read when the page is built.
export default async function HomePage({ params }: HomeProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { catalog, portfolio } = readers();
  const [text, photos, services] = await Promise.all([
    loadHomeText(locale, catalog),
    portfolio.featuredPhotos(),
    catalog.activeServices(),
  ]);
  return <Home text={text} photos={photos} services={services} />;
}
