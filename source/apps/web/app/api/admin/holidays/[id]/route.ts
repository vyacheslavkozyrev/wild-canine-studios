import { withAdminRoute } from "../../../../../auth/guard";
import {
  adminMethodNotAllowed,
  adminResult,
  holidayChanges,
  holidayFields,
  readJsonBody,
} from "../../admin-endpoint";

interface HolidayContext {
  readonly params: Promise<{ id: string }>;
}

/**
 * Saves a stored holiday date through `saveHolidayDate` (F-12 AC-026): an id
 * not stored is a 404 and writes nothing.
 */
export const PUT = withAdminRoute<HolidayContext>(async (request, context) => {
  const { id } = await context.params;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  return adminResult(
    await holidayChanges().saveHolidayDate(
      { ...holidayFields(body.value), id },
      new Date(),
    ),
  );
});

/** Deletes a holiday date through `deleteHolidayDate` (F-12 AC-026). */
export const DELETE = withAdminRoute<HolidayContext>(
  async (_request, context) => {
    const { id } = await context.params;
    return adminResult(await holidayChanges().deleteHolidayDate(id));
  },
);

const notAllowed = adminMethodNotAllowed("PUT, DELETE");
export {
  notAllowed as GET,
  notAllowed as POST,
  notAllowed as PATCH,
  notAllowed as OPTIONS,
};
