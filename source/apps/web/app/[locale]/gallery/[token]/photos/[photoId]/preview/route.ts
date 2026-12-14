import { galleryPreview, GALLERY_COOKIE_NAME } from "@wcs/server";
import { photoStores } from "../../../../../../api/admin/photo-endpoint";
import {
  GALLERY_HEADERS,
  galleryJson,
  galleryNotFound,
  requestCookie,
} from "../../../../../../api/gallery-endpoint";
import { contentRepositories } from "../../../../../../../site/content";

export const dynamic = "force-dynamic";

// The watermarked preview of one photo, served to a browser holding the unlock cookie (F-18
// AC-011, AC-029). It sits under `/gallery`, the path the cookie is scoped to, in both
// languages. The bytes are proxied from the previews store, so no storage link and no
// original ever reaches the browser; every failure is the same 404 except a storage fault, a 503.

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string; photoId: string }> },
): Promise<Response> {
  const { token, photoId } = await context.params;
  const result = await galleryPreview(
    token,
    requestCookie(request, GALLERY_COOKIE_NAME),
    photoId,
    new Date(),
    {
      repositories: contentRepositories(),
      previews: photoStores().previews,
    },
  );
  if (result.kind === "unavailable")
    return galleryJson({ error: "unavailable" }, 503);
  if (result.kind !== "image") return galleryNotFound();
  return new Response(Uint8Array.from(result.bytes), {
    headers: {
      ...GALLERY_HEADERS,
      "Cache-Control": "private, max-age=300",
      "Content-Type": "image/jpeg",
    },
  });
}
