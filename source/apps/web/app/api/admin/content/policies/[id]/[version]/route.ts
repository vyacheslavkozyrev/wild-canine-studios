import { withAdminRoute } from "../../../../../../../auth/guard";
import {
  adminContent,
  adminMethodNotAllowed,
  adminResult,
  currentTime,
  policyDraftInput,
  policyTarget,
  readJsonBody,
  type PolicyContext,
} from "../../../../admin-endpoint";

/** Saves a draft's titles, bodies and legal review through
 * `editPolicyDraft`; any other version is refused (F-08 AC-035, AC-042). */
export const PUT = withAdminRoute<PolicyContext>(async (request, context) => {
  const target = await policyTarget(context);
  if (!target.ok) return target.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const input = policyDraftInput(target.policyId, target.version, body.value);
  return adminResult(
    await adminContent().changes.editPolicyDraft(input, currentTime()),
  );
});

/** Discards a draft through `discardPolicyDraft`; anything but a draft is
 * refused with `not_a_draft` (AC-036). */
export const DELETE = withAdminRoute<PolicyContext>(
  async (_request, context) => {
    const target = await policyTarget(context);
    if (!target.ok) return target.response;
    return adminResult(
      await adminContent().changes.discardPolicyDraft(
        target.policyId,
        target.version,
      ),
    );
  },
);

const notAllowed = adminMethodNotAllowed("PUT, DELETE");
export {
  notAllowed as GET,
  notAllowed as POST,
  notAllowed as PATCH,
  notAllowed as OPTIONS,
};
