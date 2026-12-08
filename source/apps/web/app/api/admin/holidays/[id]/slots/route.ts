import { err } from "@wcs/core";
import { withAdminRoute } from "../../../../../../auth/guard";
import {
  adminMethodNotAllowed,
  adminResult,
  holidayChanges,
  readJsonBody,
} from "../../../admin-endpoint";

interface SlotContext {
  readonly params: Promise<{ id: string }>;
}

/**
 * Closes or reopens one slot through `setHolidaySlotClosed` (F-12 AC-026):
 * the body names the slot by its `startTime` and says `closed`; a held or
 * booked slot is refused by `core`.
 */
export const PUT = withAdminRoute<SlotContext>(async (request, context) => {
  const { id } = await context.params;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const { startTime, closed } = body.value;
  if (typeof startTime !== "string") {
    return adminResult(err("invalid_input", ["startTime"]));
  }
  if (typeof closed !== "boolean") {
    return adminResult(err("invalid_input", ["closed"]));
  }
  return adminResult(
    await holidayChanges().setHolidaySlotClosed(
      id,
      startTime,
      closed,
      new Date(),
    ),
  );
});

const notAllowed = adminMethodNotAllowed("PUT");
export {
  notAllowed as GET,
  notAllowed as POST,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
