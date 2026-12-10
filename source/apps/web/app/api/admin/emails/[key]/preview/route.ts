import { withAdminRoute } from "../../../../../../auth/guard";
import {
  adminMethodNotAllowed,
  emailAdmin,
  emailNotFound,
  emailResult,
  knownEmailKey,
  readJsonBody,
} from "../../../admin-endpoint";

interface EmailContext {
  readonly params: Promise<{ key: string }>;
}

/**
 * Renders the given, possibly unsaved, text of a template through
 * `previewEmail` (F-09 AC-025): nothing is written and nothing is sent.
 */
export const POST = withAdminRoute<EmailContext>(async (request, context) => {
  const key = knownEmailKey((await context.params).key);
  if (key === null) return emailNotFound();
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  return emailResult(await emailAdmin().previewEmail(key, body.value));
});

const notAllowed = adminMethodNotAllowed("POST");
export {
  notAllowed as GET,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
