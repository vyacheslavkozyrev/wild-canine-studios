import { readers } from "@wcs/server";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { Services } from "../../../components/services/services";
import { loadServicesText } from "../../../components/services/services-text";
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

// The services page (F-06 US-003): its text from `content/<locale>/
// services.md` with the amounts and periods of the catalog, and the services
// of the catalog reader, read when the page is built.
export default async function ServicesPage({ params }: ServicesProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { catalog } = readers();
  const [text, services] = await Promise.all([
    loadServicesText(locale, catalog),
    catalog.activeServices(),
  ]);
  return <Services text={text} services={services} />;
}
