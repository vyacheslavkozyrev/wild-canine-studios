import { parseFilter } from "@wcs/core";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { Portfolio } from "../../../components/portfolio/portfolio";
import { routing } from "../../../i18n/routing";
import { portfolioPhotos } from "../../../site/content";
import { pageMetadata } from "../../../site/metadata";
import { pageById } from "../../../site/pages";

const page = pageById("portfolio");

interface PortfolioProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ filter?: string | string[] }>;
}

export async function generateMetadata({
  params,
}: Pick<PortfolioProps, "params">): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata(page, locale);
}

// The Portfolio page (F-10 AC-010 to AC-014): the published photos read from
// the database in their order, narrowed by `?filter=`; a failed read throws
// and the site's error page answers (500).
export default async function PortfolioPage({
  params,
  searchParams,
}: PortfolioProps) {
  const [{ locale }, { filter }] = await Promise.all([params, searchParams]);
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);
  const photos = await portfolioPhotos();
  return (
    <Portfolio
      photos={photos}
      filter={parseFilter(Array.isArray(filter) ? filter[0] : filter)}
    />
  );
}
