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
 * Saves the order of the services through `saveServiceOrder` (F-11 AC-016,
 * AC-023): `ids` lists every stored service once, first to last; the answer
 * is the services in their new order.
 */
export const PUT = withAdminRoute<unknown>(async (request) => {
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  // Only the shape is known here: `core` checks the ids before the write.
  const ids = body.value.ids as readonly Id[];
  return adminResult(
    await adminContent().changes.saveServiceOrder(ids, currentTime()),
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
