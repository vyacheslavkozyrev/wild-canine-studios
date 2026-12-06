import { withAdminRoute } from "../../../../../../auth/guard";
import {
  adminContent,
  adminMethodNotAllowed,
  adminResult,
  currentTime,
  policyDraftInput,
  policyTarget,
  readJsonBody,
  type PolicyContext,
} from "../../../admin-endpoint";

/** Every version of a policy, drafts included, newest first (F-08 AC-033,
 * AC-042). */
export const GET = withAdminRoute<PolicyContext>(async (_request, context) => {
  const target = await policyTarget(context);
  if (!target.ok) return target.response;
  return adminResult(
    await adminContent().adminReader.policyVersions(target.policyId),
  );
});

/** Creates a draft through `createPolicyDraft`; `core` refuses a second
 * draft, a version not greater than every other or not a version (AC-034). */
export const POST = withAdminRoute<PolicyContext>(async (request, context) => {
  const target = await policyTarget(context);
  if (!target.ok) return target.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const input = policyDraftInput(
    target.policyId,
    body.value.version,
    body.value,
  );
  return adminResult(
    await adminContent().changes.createPolicyDraft(input, currentTime()),
  );
});

const notAllowed = adminMethodNotAllowed("GET, POST");
export {
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
