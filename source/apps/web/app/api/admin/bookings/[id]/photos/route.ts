import { startPhotoUpload } from "@wcs/server";
import { withAdminRoute } from "../../../../../../auth/guard";
import { adminMethodNotAllowed, readJsonBody } from "../../../admin-endpoint";
import {
  photoContext,
  photoResult,
  type PhotoContext,
} from "../../../photo-endpoint";

/** Starts the upload of files to a session: one write-only link per accepted
 * file (F-17 AC-004, AC-007). Body: `{ files: [{ name, size, type }] }`. */
export const POST = withAdminRoute<PhotoContext>(async (request, context) => {
  const { id } = await context.params;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  return photoResult(
    await startPhotoUpload(id, body.value.files, photoContext()),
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
