import { withAdminRoute } from "../../../../../../../../auth/guard";
import {
  adminContent,
  adminMethodNotAllowed,
  adminResult,
  currentTime,
  policyTarget,
  readJsonBody,
  type PolicyContext,
} from "../../../../../admin-endpoint";

/** Publishes a draft with the chosen legal review through `publishPolicy`,
 * which retires the previous version and revalidates the policy's page
 * (F-08 AC-037, AC-042). */
export const POST = withAdminRoute<PolicyContext>(async (request, context) => {
  const target = await policyTarget(context);
  if (!target.ok) return target.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  return adminResult(
    await adminContent().changes.publishPolicy(
      target.policyId,
      target.version,
      body.value.legalReview,
      currentTime(),
    ),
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
