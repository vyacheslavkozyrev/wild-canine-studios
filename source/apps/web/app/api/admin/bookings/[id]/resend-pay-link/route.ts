import { resendPayLink } from "@wcs/server";
import { withAdminRoute } from "../../../../../../auth/guard";
import {
  bookingActionContext,
  bookingActionResult,
  paymentsNotConfigured,
  postOnly,
  type BookingContext,
} from "../../../booking-endpoint";

/** Sends a new pay link, the old one stops working (F-16 AC-014, AC-036). */
export const POST = withAdminRoute<BookingContext>(
  async (_request, context) => {
    const unset = paymentsNotConfigured();
    if (unset !== null) return unset;
    const { id } = await context.params;
    return bookingActionResult(await resendPayLink(id, bookingActionContext()));
  },
);

export {
  postOnly as GET,
  postOnly as PUT,
  postOnly as PATCH,
  postOnly as DELETE,
  postOnly as OPTIONS,
};
