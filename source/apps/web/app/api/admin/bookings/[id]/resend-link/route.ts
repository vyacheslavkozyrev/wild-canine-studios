import { resendSigningLink } from "@wcs/server";
import { withAdminRoute } from "../../../../../../auth/guard";
import { contentRepositories } from "../../../../../../site/content";
import { emailService } from "../../../../book/book-endpoint";
import {
  adminJson,
  adminMethodNotAllowed,
  readJsonBody,
  releaseResult,
} from "../../../admin-endpoint";

interface BookingContext {
  readonly params: Promise<{ id: string }>;
}

/** Sends a new signing link to a missing adult (F-15 AC-033). */
export const POST = withAdminRoute<BookingContext>(async (request, context) => {
  const { id } = await context.params;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const { adultIndex } = body.value;
  if (!Number.isInteger(adultIndex) || (adultIndex as number) < 0) {
    return adminJson({ error: "invalid_input", path: ["adultIndex"] }, 400);
  }
  return releaseResult(
    await resendSigningLink(id, adultIndex as number, {
      repositories: contentRepositories(),
      now: new Date(),
      email: emailService(),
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
