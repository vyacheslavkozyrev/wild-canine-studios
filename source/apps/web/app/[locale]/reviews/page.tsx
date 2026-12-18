import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { ReviewList } from "../../../components/reviews/review-list";
import { routing } from "../../../i18n/routing";
import { publishedReviewList } from "../../../site/content";
import { pageMetadata } from "../../../site/metadata";
import { pageById } from "../../../site/pages";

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

// The Reviews page (F-22 AC-031 to AC-038): the published reviews read through
// `readPublishedReviews`, cached under the reviews tag. A failed read keeps serving the
// cached page; with none cached the read throws and the site's error page answers.
export default async function ReviewsPage({ params }: ReviewsProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  return <ReviewList reviews={await publishedReviewList()} />;
}
