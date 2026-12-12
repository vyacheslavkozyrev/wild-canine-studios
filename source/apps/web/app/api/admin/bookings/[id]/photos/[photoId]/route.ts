import { removePhoto } from "@wcs/server";
import { withAdminRoute } from "../../../../../../../auth/guard";
import { adminMethodNotAllowed } from "../../../../admin-endpoint";
import {
  photoContext,
  photoOfBooking,
  photoResult,
  type PhotoContext,
} from "../../../../photo-endpoint";

/** Removes one photo while the gallery is unpublished; one photo per call
 * (F-17 AC-041, AC-043). */
export const DELETE = withAdminRoute<PhotoContext>(
  async (_request, context) => {
    const target = await photoOfBooking(context);
    if (!target.ok) return target.response;
    return photoResult(await removePhoto(target.photoId, photoContext()));
  },
);

const notAllowed = adminMethodNotAllowed("DELETE");
export {
  notAllowed as GET,
  notAllowed as POST,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as OPTIONS,
};
