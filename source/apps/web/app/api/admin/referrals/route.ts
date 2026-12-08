import { withAdminRoute } from "../../../../auth/guard";
import {
  adminMethodNotAllowed,
  adminResult,
  currentTime,
  readJsonBody,
  referralChanges,
  referrerFields,
} from "../admin-endpoint";

/**
 * Adds a referrer through `saveReferrer` (F-13 AC-007): the answer is the
 * saved referrer with its new id; `core` checks every field and the code.
 */
export const POST = withAdminRoute<unknown>(async (request) => {
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  return adminResult(
    await referralChanges().saveReferrer(
      referrerFields(body.value),
      currentTime(),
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
