import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { StubPage } from "../../../components/stub-page";
import { pageMetadata } from "../../../site/metadata";
import { pageById } from "../../../site/pages";

// The Contact page: a stub until F-06 writes it (F-05 D1).
const page = pageById("contact");

interface ContactProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({
  params,
}: ContactProps): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata(page, locale);
}

export default async function ContactPage({ params }: ContactProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <StubPage page={page} />;
}
