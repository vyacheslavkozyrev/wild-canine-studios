import { readers } from "@wcs/server";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { Faq } from "../../../components/text-page/faq";
import { loadFaqText } from "../../../components/text-page/text-page-text";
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

// The FAQ page (F-06 US-004): its questions from `content/<locale>/faq.md` and
// "What to prepare" from `prepare.md`, with the amounts and periods of the
// catalog, read when the page is built.
export default async function FaqPage({ params }: FaqProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Faq text={await loadFaqText(locale, readers().catalog)} />;
}
