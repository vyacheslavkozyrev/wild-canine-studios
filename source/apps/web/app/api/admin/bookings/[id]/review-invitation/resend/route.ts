import { resendReviewInvitation } from "@wcs/server";
import { withAdminRoute } from "../../../../../../../auth/guard";
import { contentRepositories } from "../../../../../../../site/content";
import { emailService } from "../../../../../book/book-endpoint";
import { adminJson } from "../../../../admin-endpoint";
import { postOnly, type BookingContext } from "../../../../booking-endpoint";
import { reviewChangeResult } from "../../../../../review-endpoint";

/**
 * Sends the review invitation again (F-22 AC-005): 200 with `sent`, `skipped` or `failed`
 * and its reason; 404; 409 once a review is received; 503.
 */
export const POST = withAdminRoute<BookingContext>(
  async (_request, context) => {
    const { id } = await context.params;
    const result = await resendReviewInvitation(id, {
      repositories: contentRepositories(),
      email: emailService(),
      now: new Date(),
      siteUrl: process.env["SITE_URL"]?.trim() || undefined,
    });
    if (!result.ok) return reviewChangeResult(result, null);
    return adminJson(
      result.value.result === "failed"
        ? { status: "failed", reason: result.value.reason }
        : { status: result.value.result },
    );
  },
);

export {
  postOnly as GET,
  postOnly as PUT,
  postOnly as PATCH,
  postOnly as DELETE,
  postOnly as OPTIONS,
};
