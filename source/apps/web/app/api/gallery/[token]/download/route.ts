import { createDeliveryStore, downloadPhoto } from "@wcs/server";
import { contentRepositories } from "../../../../../site/content";
import { readBookingBody } from "../../../book/book-endpoint";
import {
  galleryCookie,
  galleryDownloadResult,
  galleryJson,
  galleryNotAllowed,
} from "../../../gallery-endpoint";

export const dynamic = "force-dynamic";

const MAX_PHOTO_ID_LENGTH = 100;

/** A short-lived link to one delivered original: body `{ photoId }` (F-20 AC-005, AC-006, AC-007, AC-021). */
export async function POST(
  request: Request,
  ctx: { params: Promise<{ token: string }> },
): Promise<Response> {
  const { token } = await ctx.params;
  const body = await readBookingBody(request);
  if (!body.ok) {
    return galleryJson(await body.response.json(), body.response.status);
  }
  const input =
    typeof body.value === "object" && body.value !== null
      ? (body.value as { photoId?: unknown })
      : {};
  if (
    typeof input.photoId !== "string" ||
    input.photoId.length === 0 ||
    input.photoId.length > MAX_PHOTO_ID_LENGTH
  )
    return galleryJson({ error: "invalid_input" }, 400);

  return galleryDownloadResult(
    await downloadPhoto(
      token,
      galleryCookie(request),
      input.photoId,
      new Date(),
      {
        repositories: contentRepositories(),
        store: createDeliveryStore(process.env),
      },
    ),
  );
}

const notAllowed = galleryNotAllowed("POST");
export {
  notAllowed as GET,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
};
