import { approveBooking } from "@wcs/server";
import { withAdminRoute } from "../../../../../../auth/guard";
import { adminJson, readJsonBody } from "../../../admin-endpoint";
import {
  bookingActionContext,
  bookingActionResult,
  paymentsNotConfigured,
  postOnly,
  type BookingContext,
} from "../../../booking-endpoint";

/** Approves a requested booking (F-16 AC-006, AC-007, AC-036, AC-039: not without Stripe). */
export const POST = withAdminRoute<BookingContext>(async (request, context) => {
  const unset = paymentsNotConfigured();
  if (unset !== null) return unset;
  const { id } = await context.params;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const { agreedTime } = body.value;
  if (agreedTime !== undefined && typeof agreedTime !== "string") {
    return adminJson({ error: "invalid_input", path: ["agreedTime"] }, 400);
  }
  return bookingActionResult(
    await approveBooking(
      id,
      agreedTime === undefined ? {} : { agreedTime },
      bookingActionContext(),
    ),
  );
});

export {
  postOnly as GET,
  postOnly as PUT,
  postOnly as PATCH,
  postOnly as DELETE,
  postOnly as OPTIONS,
};
