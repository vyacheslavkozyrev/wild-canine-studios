import type { AdminReviewList } from "@wcs/server";
import type { Metadata } from "next";
import { requireAdminPage } from "../../../../auth/guard";
import { ReviewsPage } from "../../../../components/admin/reviews/reviews-page";
import { adminTranslator } from "../../../../i18n/admin";
import { ContentReadError, storedAdminReviews } from "../../../../site/content";

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Sections.reviews") }),
};

// The Reviews section at `/admin/reviews` (F-22 AC-022; screens 11 and 14),
// read fresh; the studio email of a new review links here.
export default async function AdminReviewsPage() {
  const session = await requireAdminPage("/admin/reviews");
  if (session.status !== "admin") return null;
  let reviews: AdminReviewList | null;
  try {
    reviews = await storedAdminReviews();
  } catch (error) {
    if (!(error instanceof ContentReadError)) throw error;
    reviews = null;
  }
  return <ReviewsPage reviews={reviews} />;
}
