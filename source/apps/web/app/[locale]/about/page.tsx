import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { About } from "../../../components/text-page/about";
import { loadAboutText } from "../../../components/text-page/text-page-text";
import { routing } from "../../../i18n/routing";
import { pageMetadata } from "../../../site/metadata";
import { pageById } from "../../../site/pages";

const page = pageById("about");

interface AboutProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({
  params,
}: AboutProps): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata(page, locale);
}

// The About page (F-06 US-004): its text from the `about` page text with the
// periods of the catalog, read from the database (F-07 AC-015).
export default async function AboutPage({ params }: AboutProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);
  return <About text={await loadAboutText(locale)} />;
}
