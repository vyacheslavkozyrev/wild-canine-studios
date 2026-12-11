import { releaseChoiceInForce, studioDateOf } from "@wcs/core";
import { recordReleaseChange } from "@wcs/server";
import { withAdminRoute } from "../../../../../../auth/guard";
import { contentRepositories } from "../../../../../../site/content";
import {
  adminJson,
  adminMethodNotAllowed,
  readJsonBody,
  releaseResult,
} from "../../../admin-endpoint";

interface BookingContext {
  readonly params: Promise<{ id: string }>;
}

/**
 * Records a change received in writing, for future use only (F-15 AC-036,
 * AC-038): the fields are picked by name, `core` checks each one, and the
 * signed release is never edited. Answers the choice now in force.
 */
export const POST = withAdminRoute<BookingContext>(async (request, context) => {
  const { id } = await context.params;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const { releaseId, choice, partnerSharing, receivedOn } = body.value;
  if (typeof releaseId !== "string" || releaseId === "") {
    return adminJson({ error: "invalid_input", path: ["releaseId"] }, 400);
  }
  const now = new Date();
  const today = studioDateOf(now);
  if (!today.ok) return adminJson({ error: "unavailable" }, 503);
  const changed = await recordReleaseChange(
    id,
    releaseId,
    { choice, partnerSharing, receivedOn },
    today.value,
    { repositories: contentRepositories(), now },
  );
  if (!changed.ok) return releaseResult(changed);
  return adminJson(releaseChoiceInForce(changed.value));
});

const notAllowed = adminMethodNotAllowed("POST");
export {
  notAllowed as GET,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
