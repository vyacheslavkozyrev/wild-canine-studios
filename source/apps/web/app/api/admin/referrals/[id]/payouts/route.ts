import { withAdminRoute } from "../../../../../../auth/guard";
import {
  adminMethodNotAllowed,
  adminResult,
  currentTime,
  payoutBody,
  readJsonBody,
  referralChanges,
} from "../../../admin-endpoint";

interface ReferrerContext {
  readonly params: Promise<{ id: string }>;
}

/**
 * Records a payout through `recordPayout` (F-13 AC-007): the amount (`amount`)
 * is typed in dollars; one over what is owed is refused with 400
 * `payout_exceeds_owed`, an unknown referrer is a 404.
 */
export const POST = withAdminRoute<ReferrerContext>(
  async (request, context) => {
    const { id } = await context.params;
    const body = await readJsonBody(request);
    if (!body.ok) return body.response;
    const payout = payoutBody(body.value);
    if (!payout.ok) return adminResult(payout);
    return adminResult(
      await referralChanges().recordPayout(id, payout.value, currentTime()),
    );
  },
);

const notAllowed = adminMethodNotAllowed("POST");
export {
  notAllowed as GET,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
