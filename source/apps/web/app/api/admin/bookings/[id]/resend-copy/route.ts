import { createReleaseCopyQueue, resendCopy } from "@wcs/server";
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

/** Queues the signed copy of one release of the booking again (F-15 AC-033). */
export const POST = withAdminRoute<BookingContext>(async (request, context) => {
  const { id } = await context.params;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const { releaseId } = body.value;
  if (typeof releaseId !== "string" || releaseId === "") {
    return adminJson({ error: "invalid_input", path: ["releaseId"] }, 400);
  }
  return releaseResult(
    await resendCopy(id, releaseId, {
      repositories: contentRepositories(),
      queue: createReleaseCopyQueue(process.env),
    }),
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
