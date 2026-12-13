import { startPhotoUpload } from "@wcs/server";
import { withAdminRoute } from "../../../../../../auth/guard";
import {
  adminJson,
  adminMethodNotAllowed,
  readJsonBody,
} from "../../../admin-endpoint";
import {
  PHOTO_PAGE_SIZE,
  storedSessionPhotos,
} from "../../../../../../site/admin-photos";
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

/** One page of the photo list: `?page=N`, 1-based (F-17 AC-030, AC-035). The
 * row is the read function's; the original is never linked. */
export const GET = withAdminRoute<PhotoContext>(async (request, context) => {
  const { id } = await context.params;
  const asked = Number(new URL(request.url).searchParams.get("page") ?? "1");
  const page = Number.isInteger(asked) && asked >= 1 ? asked : 1;
  const { result } = await storedSessionPhotos(
    id,
    PHOTO_PAGE_SIZE,
    (page - 1) * PHOTO_PAGE_SIZE,
  );
  if (result.kind === "not_found") {
    return photoResult({ ok: false, error: "not_found" });
  }
  if (result.kind === "error") {
    return photoResult({ ok: false, error: "unavailable" });
  }
  if (result.kind === "unavailable") {
    return photoResult({ ok: false, error: "booking_closed_to_uploads" });
  }
  const { counts, rows } = result.value;
  return adminJson({
    counts,
    page,
    rows: rows.map((row) => ({
      id: row.id,
      fileName: row.fileName,
      sizeBytes: row.sizeBytes,
      state: row.state,
      reason: row.reason,
      canRetry: row.canRetry,
    })),
  });
});

const notAllowed = adminMethodNotAllowed("GET, POST");
export {
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
