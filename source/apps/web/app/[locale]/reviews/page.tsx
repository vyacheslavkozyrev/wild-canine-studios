import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { StubPage } from "../../../components/stub-page";
import { pageMetadata } from "../../../site/metadata";
import { pageById } from "../../../site/pages";

// The Reviews page: a stub until F-21 builds it (F-05 D1).
const page = pageById("reviews");

interface ReviewsProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({
  params,
}: ReviewsProps): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata(page, locale);
}

export default async function ReviewsPage({ params }: ReviewsProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <StubPage page={page} />;
}
