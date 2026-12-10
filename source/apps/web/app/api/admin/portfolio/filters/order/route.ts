import { withAdminRoute } from "../../../../../../auth/guard";
import {
  adminMethodNotAllowed,
  adminResult,
  currentTime,
  portfolioFilterChanges,
  readJsonBody,
} from "../../../admin-endpoint";

/**
 * Saves the order of the filters through `reorderPortfolioFilters` (F-31
 * AC-009): `keys` lists every stored key once, first to last; any other list
 * is `invalid_order` and nothing is stored.
 */
export const PUT = withAdminRoute<unknown>(async (request) => {
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  return adminResult(
    await portfolioFilterChanges().reorderPortfolioFilters(
      body.value.keys,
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
