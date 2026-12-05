import { readers } from "@wcs/server";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { Contact } from "../../../components/contact/contact";
import { loadContactText } from "../../../components/contact/contact-text";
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

// The Contact page (F-06 US-005): its text from `content/<locale>/contact.md`,
// the studio's details from the studio settings in `core`, read when the page
// is built.
export default async function ContactPage({ params }: ContactProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Contact text={await loadContactText(locale, readers().catalog)} />;
}
