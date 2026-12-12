import { cancelByStudio, paymentGatewayFromEnv } from "@wcs/server";
import { withAdminRoute } from "../../../../../../auth/guard";
import {
  bookingActionContext,
  bookingActionResult,
  postOnly,
  readNoteBody,
  type BookingContext,
} from "../../../booking-endpoint";

/** Cancels a confirmed booking for the studio, the deposit is refunded first (F-16 AC-034, AC-036). */
export const POST = withAdminRoute<BookingContext>(async (request, context) => {
  const { id } = await context.params;
  const body = await readNoteBody(request);
  if (!body.ok) return body.response;
  return bookingActionResult(
    await cancelByStudio(id, body.input, {
      ...bookingActionContext(),
      gateway: paymentGatewayFromEnv(),
    }),
  );
});

export {
  postOnly as GET,
  postOnly as PUT,
  postOnly as PATCH,
  postOnly as DELETE,
  postOnly as OPTIONS,
};
