import { resendAfterFailure, resendGalleryLink } from "@wcs/server";
import { withAdminRoute } from "../../../../../../../auth/guard";
import {
  adminJson,
  adminMethodNotAllowed,
  readJsonBody,
} from "../../../../admin-endpoint";
import {
  galleryContext,
  galleryResult,
  type GalleryRouteContext,
} from "../../../../gallery-endpoint";

/**
 * Sends the gallery email again (F-18 AC-044). An empty body mails the link only; the body
 * `{ afterFailure: true, password? }` repeats a failed send, with the password the page still
 * holds when the email carries it.
 */
export const POST = withAdminRoute<GalleryRouteContext>(
  async (request, context) => {
    const { id } = await context.params;
    // No body at all: the page sends no content type then. Next.js can still hand over an empty
    // stream instead of `null`, so the body itself is not the test; the read below is size-limited.
    if (request.body === null || request.headers.get("content-type") === null) {
      return galleryResult(await resendGalleryLink(id, galleryContext()));
    }
    const body = await readJsonBody(request);
    if (!body.ok) return body.response;
    const { afterFailure, password } = body.value;
    if (
      (afterFailure !== undefined && typeof afterFailure !== "boolean") ||
      (password !== undefined && typeof password !== "string")
    ) {
      return adminJson({ error: "invalid_input" }, 400);
    }
    return galleryResult(
      afterFailure === true
        ? await resendAfterFailure(id, { ...galleryContext(), password })
        : await resendGalleryLink(id, galleryContext()),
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
