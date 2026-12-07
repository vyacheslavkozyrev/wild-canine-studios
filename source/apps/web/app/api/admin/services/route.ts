import { withAdminRoute } from "../../../../auth/guard";
import {
  adminContent,
  adminMethodNotAllowed,
  adminResult,
  currentTime,
  readJsonBody,
  serviceBody,
} from "../admin-endpoint";

/**
 * Adds a service through `addService` (F-11 AC-013, AC-023): the price is
 * typed in dollars; the answer is the saved service, whose `id` was made
 * from its English name.
 */
export const POST = withAdminRoute<unknown>(async (request) => {
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const input = serviceBody(body.value);
  if (!input.ok) return adminResult(input);
  return adminResult(
    await adminContent().changes.addService(input.value, currentTime()),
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
