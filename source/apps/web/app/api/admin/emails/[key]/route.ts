import { withAdminRoute } from "../../../../../auth/guard";
import {
  adminMethodNotAllowed,
  emailChanges,
  emailNotFound,
  emailResult,
  knownEmailKey,
  readJsonBody,
} from "../../admin-endpoint";

interface EmailContext {
  readonly params: Promise<{ key: string }>;
}

/**
 * Saves the text of a template through `saveEmailTemplate` (F-09 AC-025):
 * the body is the template; `core` checks it and the placeholders, and an
 * unknown key is a 404 with nothing written.
 */
export const PUT = withAdminRoute<EmailContext>(async (request, context) => {
  const key = knownEmailKey((await context.params).key);
  if (key === null) return emailNotFound();
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  return emailResult(
    await emailChanges().saveEmailTemplate(key, body.value, new Date()),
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
