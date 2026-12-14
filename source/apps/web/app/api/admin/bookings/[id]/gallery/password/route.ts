import { changeGalleryPassword } from "@wcs/server";
import { withAdminRoute } from "../../../../../../../auth/guard";
import { adminMethodNotAllowed } from "../../../../admin-endpoint";
import {
  galleryContext,
  galleryResult,
  type GalleryRouteContext,
} from "../../../../gallery-endpoint";

/** Makes a new password and mails it; the answer holds it once (F-18 AC-040). */
export const POST = withAdminRoute<GalleryRouteContext>(
  async (_request, context) => {
    const { id } = await context.params;
    return galleryResult(await changeGalleryPassword(id, galleryContext()));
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
