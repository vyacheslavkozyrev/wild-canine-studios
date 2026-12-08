import { withAdminRoute } from "../../../../../auth/guard";
import {
  adminContent,
  adminMethodNotAllowed,
  adminResult,
  currentTime,
  readJsonBody,
} from "../../admin-endpoint";

/**
 * Saves the referral discount rate through `saveDiscountRate` (F-13 AC-007):
 * the body is `{ percent }`; `core` checks the rate and the services' prices.
 */
export const PUT = withAdminRoute<unknown>(async (request) => {
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  return adminResult(
    await adminContent().changes.saveDiscountRate(
      body.value.percent,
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
