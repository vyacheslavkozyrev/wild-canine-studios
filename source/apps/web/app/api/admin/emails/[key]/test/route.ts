import { withAdminRoute } from "../../../../../../auth/guard";
import {
  adminJson,
  adminMethodNotAllowed,
  emailAdmin,
  emailNotFound,
  knownEmailKey,
} from "../../../admin-endpoint";

interface EmailContext {
  readonly params: Promise<{ key: string }>;
}

/**
 * Sends the saved text of a template to the studio's email through
 * `sendTestEmail` (F-09 AC-025): a failed send is a 502 with its reason,
 * never an address or a text. The request has no body to read.
 */
export const POST = withAdminRoute<EmailContext>(async (request, context) => {
  const key = knownEmailKey((await context.params).key);
  if (key === null) return emailNotFound();
  const result = await emailAdmin().sendTestEmail(key);
  if (result.ok) return adminJson({ ok: true });
  return adminJson({ error: "send_failed", reason: result.reason }, 502);
});

const notAllowed = adminMethodNotAllowed("POST");
export {
  notAllowed as GET,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
