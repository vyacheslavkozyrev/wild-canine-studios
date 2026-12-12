import { previewBlobName } from "@wcs/core";
import {
  PRIVATE_NO_STORE,
  withAdminRoute,
} from "../../../../../../../../auth/guard";
import {
  adminJson,
  adminMethodNotAllowed,
} from "../../../../../admin-endpoint";
import {
  photoOfBooking,
  photoStores,
  type PhotoContext,
} from "../../../../../photo-endpoint";
import { contentRepositories } from "../../../../../../../../site/content";

/** The watermarked preview of a ready photo, for the signed-in admin only;
 * never the original (F-17 AC-031). 404 for another photo state. */
export const GET = withAdminRoute<PhotoContext>(async (_request, context) => {
  const target = await photoOfBooking(context);
  if (!target.ok) return target.response;
  const photo = await contentRepositories().photos.get(target.photoId);
  if (!photo.ok || photo.value === null || photo.value.state !== "ready") {
    return adminJson({ error: "not_found" }, 404);
  }
  const bytes = await photoStores().previews.get(
    previewBlobName(target.bookingId, target.photoId),
  );
  if (!bytes.ok) {
    return adminJson(
      { error: bytes.error === "not_found" ? "not_found" : "unavailable" },
      bytes.error === "not_found" ? 404 : 503,
    );
  }
  return new Response(Uint8Array.from(bytes.value), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": PRIVATE_NO_STORE,
    },
  });
});

const notAllowed = adminMethodNotAllowed("GET");
export {
  notAllowed as POST,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
