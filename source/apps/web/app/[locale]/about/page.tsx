import { readers } from "@wcs/server";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { About } from "../../../components/text-page/about";
import { loadAboutText } from "../../../components/text-page/text-page-text";
import { pageMetadata } from "../../../site/metadata";
import { pageById } from "../../../site/pages";

const page = pageById("about");

// Prerendered when the site is built (F-06 AC-029): the build fails if the
// page ever reads the request, so its content files are never read per visit.
export const dynamic = "error";

interface AboutProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({
  params,
}: AboutProps): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata(page, locale);
}

// The About page (F-06 US-004): its text from `content/<locale>/about.md` with
// the periods of the catalog, read when the page is built.
export default async function AboutPage({ params }: AboutProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <About text={await loadAboutText(locale, readers().catalog)} />;
}
