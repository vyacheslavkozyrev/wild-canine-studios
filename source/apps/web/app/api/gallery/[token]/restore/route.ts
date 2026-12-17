import { paymentGatewayFromEnv, startRestoring } from "@wcs/server";
import { contentRepositories } from "../../../../../site/content";
import {
  galleryJson,
  galleryNotAllowed,
  galleryRefusal,
} from "../../../gallery-endpoint";

export const dynamic = "force-dynamic";

/**
 * Pay the restoring fee of a closed gallery (F-21 AC-014, AC-015, AC-016). No body and no
 * cookie: the link alone. Answers the Checkout address, 404 for an unknown link, 409
 * `not_available` when the gallery cannot be restored, 503 when payments are not set up or fail.
 * No answer holds an id; the fee is read on the server.
 */
export async function POST(
  _request: Request,
  ctx: { params: Promise<{ token: string }> },
): Promise<Response> {
  const { token } = await ctx.params;
  const result = await startRestoring(token, new Date(), {
    repositories: contentRepositories(),
    gateway: paymentGatewayFromEnv(),
  });
  switch (result.kind) {
    case "checkout":
      return galleryJson({ url: result.url });
    case "unknown_link":
      return galleryRefusal("unknown_link");
    case "not_available":
      return galleryJson({ error: "not_available" }, 409);
    case "not_configured":
    case "payment_failed":
      return galleryJson({ error: result.kind }, 503);
    default:
      return galleryRefusal("unavailable");
  }
}

const notAllowed = galleryNotAllowed("POST");
export {
  notAllowed as GET,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
};
