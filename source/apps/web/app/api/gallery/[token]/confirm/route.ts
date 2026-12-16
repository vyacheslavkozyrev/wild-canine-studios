import {
  confirmBalanceOrder,
  createDeliveryZipQueue,
  paymentGatewayFromEnv,
} from "@wcs/server";
import { emailService } from "../../../book/book-endpoint";
import { contentRepositories } from "../../../../../site/content";
import {
  galleryCookie,
  galleryJson,
  galleryNotAllowed,
  galleryRefusal,
} from "../../../gallery-endpoint";

export const dynamic = "force-dynamic";

/** Confirms a selection whose balance is $0, with no payment (F-19 AC-018, AC-027). */
export async function POST(
  request: Request,
  ctx: { params: Promise<{ token: string }> },
): Promise<Response> {
  const { token } = await ctx.params;
  const result = await confirmBalanceOrder(
    token,
    galleryCookie(request),
    new Date(),
    {
      repositories: contentRepositories(),
      gateway: paymentGatewayFromEnv(),
      zipQueue: createDeliveryZipQueue(process.env),
      email: emailService(),
    },
  );
  switch (result.kind) {
    case "confirmed":
      return galleryJson({ status: "confirmed" });
    case "selection_short":
      return galleryJson(
        { error: "selection_short", missing: result.missing },
        409,
      );
    case "payment_required":
    case "too_small":
      return galleryJson({ error: result.kind }, 409);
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
