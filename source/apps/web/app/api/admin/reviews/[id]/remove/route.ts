import { removeReview } from "@wcs/server";
import { withAdminRoute } from "../../../../../../auth/guard";
import { contentRepositories } from "../../../../../../site/content";
import { revalidateContent } from "../../../../../../site/revalidate";
import { adminMethodNotAllowed, readJsonBody } from "../../../admin-endpoint";
import { reviewChangeResult } from "../../../../review-endpoint";

interface ReviewRouteContext {
  readonly params: Promise<{ id: string }>;
}

const notAllowed = adminMethodNotAllowed("POST");

/** Removes a review for one policy reason (F-22 AC-024): 200 `removed`; 400; 404; 409; 503. A repeat answers 200. */
export const POST = withAdminRoute<ReviewRouteContext>(
  async (request, context) => {
    const { id } = await context.params;
    const body = await readJsonBody(request);
    if (!body.ok) return body.response;
    return reviewChangeResult(
      await removeReview(id, body.value["reason"], {
        repositories: contentRepositories(),
        now: new Date(),
        revalidate: revalidateContent,
      }),
      { status: "removed" },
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
