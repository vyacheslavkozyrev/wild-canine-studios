import { publishBookingGallery } from "@wcs/server";
import { withAdminRoute } from "../../../../../../../auth/guard";
import { adminMethodNotAllowed } from "../../../../admin-endpoint";
import {
  galleryContext,
  galleryResult,
  type GalleryRouteContext,
} from "../../../../gallery-endpoint";

/** Publishes the gallery of a booking; the answer holds the link and the one-time password
 * (F-18 AC-001, AC-002). */
export const POST = withAdminRoute<GalleryRouteContext>(
  async (_request, context) => {
    const { id } = await context.params;
    return galleryResult(await publishBookingGallery(id, galleryContext()));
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
