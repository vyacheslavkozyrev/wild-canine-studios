import { withAdminRoute } from "../../../../../auth/guard";
import {
  adminMethodNotAllowed,
  adminResult,
  currentTime,
  portfolioFilterChanges,
  readJsonBody,
} from "../../admin-endpoint";

// The routes of the portfolio filter list (F-31 AC-007 to AC-010). A route
// checks the body's shape only: `core` checks the names, the key and the
// rules of the list before the write, and the answer is the stored list.

/** The body's `key` when it is a text; anything else matches no filter. */
const keyOf = (value: unknown): string =>
  typeof value === "string" ? value : "";

/** Adds a filter at the end through `addPortfolioFilter`: `name` is
 * `{ en, es }` and the key comes from the English name (AC-007). */
export const POST = withAdminRoute<unknown>(async (request) => {
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  return adminResult(
    await portfolioFilterChanges().addPortfolioFilter(
      body.value.name,
      currentTime(),
    ),
  );
});

/** Renames the filter `key` through `renamePortfolioFilter`; its key, place
 * and photos stay (AC-008). */
export const PUT = withAdminRoute<unknown>(async (request) => {
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  return adminResult(
    await portfolioFilterChanges().renamePortfolioFilter(
      keyOf(body.value.key),
      body.value.name,
      currentTime(),
    ),
  );
});

/** Removes the filter `key` through `removePortfolioFilter`: one that a photo
 * has (`filter_in_use`) or the last one (`last_filter`) is a 409 (AC-010). */
export const DELETE = withAdminRoute<unknown>(async (request) => {
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  return adminResult(
    await portfolioFilterChanges().removePortfolioFilter(
      keyOf(body.value.key),
      currentTime(),
    ),
  );
});

const notAllowed = adminMethodNotAllowed("POST, PUT, DELETE");
export { notAllowed as GET, notAllowed as PATCH, notAllowed as OPTIONS };
