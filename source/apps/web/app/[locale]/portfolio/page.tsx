import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { StubPage } from "../../../components/stub-page";
import { pageMetadata } from "../../../site/metadata";
import { pageById } from "../../../site/pages";

// The Portfolio page: a stub until F-09 builds it (F-05 D1).
const page = pageById("portfolio");

interface PortfolioProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({
  params,
}: PortfolioProps): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata(page, locale);
}

export default async function PortfolioPage({ params }: PortfolioProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <StubPage page={page} />;
}
