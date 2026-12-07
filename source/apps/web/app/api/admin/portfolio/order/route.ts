import type { Id } from "@wcs/core";
import { withAdminRoute } from "../../../../../auth/guard";
import {
  adminContent,
  adminMethodNotAllowed,
  adminResult,
  currentTime,
  readJsonBody,
} from "../../admin-endpoint";

/**
 * Saves the order of the photos through `savePortfolioOrder` (F-10 AC-032):
 * `ids` lists every stored photo once, first to last; the answer is the
 * photos in their new order.
 */
export const PUT = withAdminRoute<unknown>(async (request) => {
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  // Only the shape is known here: `core` checks the ids before the write.
  const ids = body.value.ids as readonly Id[];
  return adminResult(
    await adminContent().changes.savePortfolioOrder(ids, currentTime()),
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
