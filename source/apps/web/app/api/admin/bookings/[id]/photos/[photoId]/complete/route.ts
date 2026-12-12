import { completePhotoUpload } from "@wcs/server";
import { withAdminRoute } from "../../../../../../../../auth/guard";
import { adminMethodNotAllowed } from "../../../../../admin-endpoint";
import {
  photoContext,
  photoOfBooking,
  photoResult,
  type PhotoContext,
} from "../../../../../photo-endpoint";

/** The browser reports one upload finished (F-17 AC-013). */
export const POST = withAdminRoute<PhotoContext>(async (_request, context) => {
  const target = await photoOfBooking(context);
  if (!target.ok) return target.response;
  return photoResult(await completePhotoUpload(target.photoId, photoContext()));
});

const notAllowed = adminMethodNotAllowed("POST");
export {
  notAllowed as GET,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
