import { createDeliveryZipQueue, rebuildZip } from "@wcs/server";
import { withAdminRoute } from "../../../../../../../auth/guard";
import { contentRepositories } from "../../../../../../../site/content";
import { adminJson } from "../../../../admin-endpoint";
import { postOnly, type BookingContext } from "../../../../booking-endpoint";

/** Builds a failed zip again (F-20 AC-023): 200 `queued`; 409 `not_paid` or `not_failed`; 503 `unavailable`. */
export const POST = withAdminRoute<BookingContext>(
  async (_request, context) => {
    const { id } = await context.params;
    const result = await rebuildZip(id, {
      repositories: contentRepositories(),
      now: new Date(),
      zipQueue: createDeliveryZipQueue(process.env),
    });
    switch (result.kind) {
      case "queued":
        return adminJson({ status: "queued" });
      case "not_paid":
      case "not_failed":
        return adminJson({ error: result.kind }, 409);
      default:
        return adminJson({ error: "unavailable" }, 503);
    }
  },
);

export {
  postOnly as GET,
  postOnly as PUT,
  postOnly as PATCH,
  postOnly as DELETE,
  postOnly as OPTIONS,
};
