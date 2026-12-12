import { declineBooking } from "@wcs/server";
import { withAdminRoute } from "../../../../../../auth/guard";
import {
  bookingActionContext,
  bookingActionResult,
  postOnly,
  readNoteBody,
  type BookingContext,
} from "../../../booking-endpoint";

/** Declines a request or a booking awaiting its deposit (F-16 AC-015, AC-036). */
export const POST = withAdminRoute<BookingContext>(async (request, context) => {
  const { id } = await context.params;
  const body = await readNoteBody(request);
  if (!body.ok) return body.response;
  return bookingActionResult(
    await declineBooking(id, body.input, bookingActionContext()),
  );
});

export {
  postOnly as GET,
  postOnly as PUT,
  postOnly as PATCH,
  postOnly as DELETE,
  postOnly as OPTIONS,
};
