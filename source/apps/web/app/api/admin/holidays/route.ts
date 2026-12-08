import { withAdminRoute } from "../../../../auth/guard";
import {
  adminMethodNotAllowed,
  adminResult,
  holidayChanges,
  holidayFields,
  readJsonBody,
} from "../admin-endpoint";

/**
 * Adds a holiday date through `saveHolidayDate` (F-12 AC-026): the answer is
 * the saved date with its new id; `core` checks every field.
 */
export const POST = withAdminRoute<unknown>(async (request) => {
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  return adminResult(
    await holidayChanges().saveHolidayDate(
      holidayFields(body.value),
      new Date(),
    ),
  );
});

const notAllowed = adminMethodNotAllowed("POST");
export {
  notAllowed as GET,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
