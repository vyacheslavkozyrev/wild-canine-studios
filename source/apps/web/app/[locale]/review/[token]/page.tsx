import type { Metadata } from "next";
import { readReviewForm } from "@wcs/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ReviewForm } from "../../../../components/review/review-form";
import { ReviewNotice } from "../../../../components/review/review-notice";
import { routing } from "../../../../i18n/routing";
import { contentRepositories, studioSettings } from "../../../../site/content";

interface ReviewPageProps {
  params: Promise<{ locale: string; token: string }>;
}

// The address carries the link token and the page reads the link's state at every request:
// no caching, no indexing, no referrer (F-22 AC-009).
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: ReviewPageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale });
  return {
    title: t("Review.metaTitle"),
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

/** The studio email from the studio settings; `undefined` when they cannot be read. */
async function studioEmail(): Promise<string | undefined> {
  try {
    return (await studioSettings()).email;
  } catch {
    return undefined;
  }
}

// The client's review page (F-22 screens 01 to 07): the form while the link is open, the
// thank-you page for a received review, a notice for a closed gallery, and one neutral
// page for an unknown, malformed or replaced link. It reads through `readReviewForm` only
// and answers in the language of its address.
export default async function ReviewPage({ params }: ReviewPageProps) {
  const { locale, token } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const result = await readReviewForm(token, new Date(), {
    repositories: contentRepositories(),
  });
  const email = await studioEmail();
  const withEmail = email === undefined ? {} : { email };
  if (!result.ok) return <ReviewNotice kind="unavailable" {...withEmail} />;
  const state = result.value;
  switch (state.kind) {
    case "open":
      return (
        <ReviewForm
          token={token}
          formOpened={state.formOpened}
          language={state.language}
        />
      );
    case "received":
      return <ReviewNotice kind="received" {...withEmail} />;
    case "closed":
      return <ReviewNotice kind="closed" {...withEmail} />;
    default:
      return <ReviewNotice kind="invalid" {...withEmail} />;
  }
}
