import { withAdminRoute } from "../../../../../auth/guard";
import {
  adminMethodNotAllowed,
  adminResult,
  currentTime,
  readJsonBody,
  referralChanges,
  referrerFields,
} from "../../admin-endpoint";

interface ReferrerContext {
  readonly params: Promise<{ id: string }>;
}

/**
 * Saves a stored referrer through `saveReferrer` (F-13 AC-007): an id not
 * stored is a 404 and writes nothing.
 */
export const PUT = withAdminRoute<ReferrerContext>(async (request, context) => {
  const { id } = await context.params;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  return adminResult(
    await referralChanges().saveReferrer(
      { ...referrerFields(body.value), id },
      currentTime(),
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
