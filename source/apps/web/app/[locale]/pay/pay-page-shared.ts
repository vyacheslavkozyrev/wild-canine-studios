import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { routing } from "../../../i18n/routing";
import { studioSettings } from "../../../site/content";

/** The metadata of every pay page: never indexed, never forwarded, because the address carries the pay token (F-16 AC-039). */
export async function payMetadata(
  params: Promise<{ locale: string }>,
): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale });
  return {
    title: t("Pay.metaTitle"),
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

/** The studio email from the studio settings; `undefined` when they cannot be read, and the page then shows the message value. */
export async function payStudioEmail(): Promise<string | undefined> {
  try {
    return (await studioSettings()).email;
  } catch {
    return undefined;
  }
}
