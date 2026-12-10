import { parseFilterChoice, type PortfolioFilterItem } from "@wcs/core";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { Portfolio } from "../../../components/portfolio/portfolio";
import { routing } from "../../../i18n/routing";
import { portfolioFilters, portfolioPhotos } from "../../../site/content";
import { pageMetadata } from "../../../site/metadata";
import { pageById } from "../../../site/pages";

const page = pageById("portfolio");

// The page reads `?filter=` per request; without this Next builds it as a static
// page and answers 500 (DYNAMIC_SERVER_USAGE) once it runs.
export const dynamic = "force-dynamic";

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
// the database in their order, narrowed by `?filter=` (a key of the stored
// list; anything else is All). A failed read of the photos throws and the
// site's error page answers (500); a failed read of the filter list shows all
// the photos with no filter row (F-31 AC-015).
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
  const list = await filterList();
  return (
    <Portfolio
      photos={photos}
      filters={list ?? []}
      filter={
        list === null
          ? "all"
          : parseFilterChoice(Array.isArray(filter) ? filter[0] : filter, list)
      }
    />
  );
}

/** The stored filter list, or `null` when it cannot be read: the page then
 * shows every photo without a filter row. */
async function filterList(): Promise<readonly PortfolioFilterItem[] | null> {
  try {
    return await portfolioFilters();
  } catch {
    return null;
  }
}
