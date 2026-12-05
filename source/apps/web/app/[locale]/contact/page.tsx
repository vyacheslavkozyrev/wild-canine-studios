import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { Contact } from "../../../components/contact/contact";
import { loadContactText } from "../../../components/contact/contact-text";
import { routing } from "../../../i18n/routing";
import { studioSettings } from "../../../site/content";
import { pageMetadata } from "../../../site/metadata";
import { pageById } from "../../../site/pages";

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

// The Contact page (F-06 US-005): its text from the `contact` page text and
// the studio's details from the studio settings, read from the database (F-07
// AC-015).
export default async function ContactPage({ params }: ContactProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);
  const [text, studio] = await Promise.all([
    loadContactText(locale),
    studioSettings(),
  ]);
  return <Contact text={text} studio={studio} />;
}
