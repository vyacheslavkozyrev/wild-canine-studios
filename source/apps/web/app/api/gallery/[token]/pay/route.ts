import { paymentGatewayFromEnv, startBalancePayment } from "@wcs/server";
import { contentRepositories } from "../../../../../site/content";
import {
  galleryCookie,
  galleryJson,
  galleryNotAllowed,
  galleryRefusal,
} from "../../../gallery-endpoint";

export const dynamic = "force-dynamic";

/** Pay the balance: answers the Checkout address, or why not (F-19 AC-015, AC-018, AC-027). */
export async function POST(
  request: Request,
  ctx: { params: Promise<{ token: string }> },
): Promise<Response> {
  const { token } = await ctx.params;
  const result = await startBalancePayment(
    token,
    galleryCookie(request),
    new Date(),
    {
      repositories: contentRepositories(),
      gateway: paymentGatewayFromEnv(),
    },
  );
  switch (result.kind) {
    case "checkout":
      return galleryJson({ url: result.url });
    case "selection_short":
      return galleryJson(
        { error: "selection_short", missing: result.missing },
        409,
      );
    case "confirm_required":
    case "order_paid":
    case "too_small":
      return galleryJson({ error: result.kind }, 409);
    case "not_configured":
    case "payment_failed":
      return galleryJson({ error: result.kind }, 503);
    default:
      return galleryRefusal(result.kind);
  }
}

const notAllowed = galleryNotAllowed("POST");
export {
  notAllowed as GET,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
};
