import { resendDeliveryEmail } from "@wcs/server";
import { withAdminRoute } from "../../../../../../../auth/guard";
import { contentRepositories } from "../../../../../../../site/content";
import { emailService } from "../../../../../book/book-endpoint";
import { adminJson } from "../../../../admin-endpoint";
import { postOnly, type BookingContext } from "../../../../booking-endpoint";

/** Sends the delivery email again (F-20 AC-029): 200 `sent`; 409 `not_paid`; 503 `not_configured`; 502 `send_failed`. */
export const POST = withAdminRoute<BookingContext>(
  async (_request, context) => {
    const { id } = await context.params;
    const result = await resendDeliveryEmail(id, {
      repositories: contentRepositories(),
      email: emailService(),
      now: new Date(),
      siteUrl: process.env["SITE_URL"]?.trim() || undefined,
    });
    switch (result.kind) {
      case "sent":
        return adminJson({ status: "sent" });
      case "not_paid":
        return adminJson({ error: "not_paid" }, 409);
      default:
        return result.reason === "not_configured"
          ? adminJson({ error: "not_configured" }, 503)
          : adminJson({ error: "send_failed" }, 502);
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
