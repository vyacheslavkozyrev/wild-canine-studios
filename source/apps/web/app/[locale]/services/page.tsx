import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { StubPage } from "../../../components/stub-page";
import { pageMetadata } from "../../../site/metadata";
import { pageById } from "../../../site/pages";

// The Services page: a stub until F-06 writes it (F-05 D1).
const page = pageById("services");

interface ServicesProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({
  params,
}: ServicesProps): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata(page, locale);
}

export default async function ServicesPage({ params }: ServicesProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <StubPage page={page} />;
}
