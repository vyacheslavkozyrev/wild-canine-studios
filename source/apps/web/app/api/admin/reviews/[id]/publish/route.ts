import { publishReview } from "@wcs/server";
import { withAdminRoute } from "../../../../../../auth/guard";
import { contentRepositories } from "../../../../../../site/content";
import { revalidateContent } from "../../../../../../site/revalidate";
import { adminMethodNotAllowed } from "../../../admin-endpoint";
import { reviewChangeResult } from "../../../../review-endpoint";

interface ReviewRouteContext {
  readonly params: Promise<{ id: string }>;
}

const notAllowed = adminMethodNotAllowed("POST");

/** Publishes a submitted review (F-22 AC-024): 200 `published`; 404; 409; 503. A repeat answers 200. */
export const POST = withAdminRoute<ReviewRouteContext>(
  async (_request, context) => {
    const { id } = await context.params;
    return reviewChangeResult(
      await publishReview(id, {
        repositories: contentRepositories(),
        now: new Date(),
        revalidate: revalidateContent,
      }),
      { status: "published" },
    );
  },
);

export {
  notAllowed as GET,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
