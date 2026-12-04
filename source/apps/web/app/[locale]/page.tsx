import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { StubPage } from "../../components/stub-page";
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

export default async function HomePage({ params }: HomeProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <StubPage page={homePage} />;
}
