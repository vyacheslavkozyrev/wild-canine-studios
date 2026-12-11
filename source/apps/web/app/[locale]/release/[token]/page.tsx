import type { Metadata } from "next";
import { readSigningPage } from "@wcs/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SigningForm } from "../../../../components/release/signing-form";
import { SigningNotice } from "../../../../components/release/signing-notice";
import { routing } from "../../../../i18n/routing";
import { contentRepositories, studioSettings } from "../../../../site/content";
import { clientAddress, requestGuard } from "../../../api/book/book-endpoint";

interface SigningProps {
  params: Promise<{ locale: string; token: string }>;
}

// Never indexed and never forwarded: the address carries the signing token,
// so no robots entry, no referrer and no caching (F-15 AC-018, AC-020).
export async function generateMetadata({
  params,
}: SigningProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale });
  return {
    title: t("Signing.metaTitle"),
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

async function studioEmail(): Promise<string> {
  try {
    return (await studioSettings()).email;
  } catch {
    return "";
  }
}

// The signing page of another adult (F-15 US-004, screens 10 to 13): read
// through `readSigningPage`, which answers one `closed` for every link that
// cannot be used. The token is never logged or put in the document title.
export default async function SigningPage({ params }: SigningProps) {
  const { locale, token } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const incoming = await headers();
  const address = clientAddress(
    new Request("http://localhost", {
      headers: { "x-forwarded-for": incoming.get("x-forwarded-for") ?? "" },
    }),
  );
  const [page, email] = await Promise.all([
    readSigningPage(token, {
      repositories: contentRepositories(),
      guard: requestGuard(),
      address,
      now: new Date(),
    }),
    studioEmail(),
  ]);
  if (!page.ok) {
    return (
      <SigningNotice
        kind={page.error.code === "closed" ? "closed" : "unavailable"}
        email={email}
      />
    );
  }
  const { clientFirstName, serviceName, sessionDates, release } = page.value;
  return (
    <SigningForm
      token={token}
      clientFirstName={clientFirstName}
      serviceName={serviceName}
      sessionDates={sessionDates}
      release={release}
      email={email}
    />
  );
}
