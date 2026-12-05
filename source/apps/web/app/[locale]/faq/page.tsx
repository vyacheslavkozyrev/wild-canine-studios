import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { Faq } from "../../../components/text-page/faq";
import { loadFaqText } from "../../../components/text-page/text-page-text";
import { routing } from "../../../i18n/routing";
import { pageMetadata } from "../../../site/metadata";
import { pageById } from "../../../site/pages";

const page = pageById("faq");

interface FaqProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({
  params,
}: FaqProps): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata(page, locale);
}

// The FAQ page (F-06 US-004): its questions from the `faq` page text and
// "What to prepare" from the `prepare` page text, with the amounts and periods
// of the catalog, read from the database (F-07 AC-015).
export default async function FaqPage({ params }: FaqProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);
  return <Faq text={await loadFaqText(locale)} />;
}
