import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { Services } from "../../../components/services/services";
import { loadServicesText } from "../../../components/services/services-text";
import { routing } from "../../../i18n/routing";
import { activeServices } from "../../../site/content";
import { pageMetadata } from "../../../site/metadata";
import { pageById } from "../../../site/pages";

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

// The services page (F-06 US-003): its page text with the amounts and periods
// of the catalog, and the active services, read from the database (F-07
// AC-015).
export default async function ServicesPage({ params }: ServicesProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);
  const [text, services] = await Promise.all([
    loadServicesText(locale),
    activeServices(),
  ]);
  return <Services text={text} services={services} />;
}
