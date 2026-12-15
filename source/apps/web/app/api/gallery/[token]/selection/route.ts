import {
  readSelection,
  setPhotoSelected,
  paymentGatewayFromEnv,
} from "@wcs/server";
import { contentRepositories } from "../../../../../site/content";
import { readBookingBody } from "../../../book/book-endpoint";
import {
  galleryCookie,
  galleryJson,
  galleryNotAllowed,
  galleryRefusal,
} from "../../../gallery-endpoint";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }> };

const MAX_PHOTO_ID_LENGTH = 100;

/** The stored selection of the gallery (F-19 AC-002). */
export async function GET(request: Request, ctx: Params): Promise<Response> {
  const { token } = await ctx.params;
  const result = await readSelection(
    token,
    galleryCookie(request),
    new Date(),
    { repositories: contentRepositories() },
  );
  return result.kind === "selection"
    ? galleryJson(result.selection)
    : galleryRefusal(result.kind);
}

/** Ticks or unticks one photo: body `{ photoId, selected }` (F-19 AC-002, AC-005, AC-027). */
export async function PUT(request: Request, ctx: Params): Promise<Response> {
  const { token } = await ctx.params;
  const body = await readBookingBody(request);
  if (!body.ok) {
    return galleryJson(await body.response.json(), body.response.status);
  }
  const input =
    typeof body.value === "object" && body.value !== null
      ? (body.value as { photoId?: unknown; selected?: unknown })
      : {};
  if (
    typeof input.photoId !== "string" ||
    input.photoId.length === 0 ||
    input.photoId.length > MAX_PHOTO_ID_LENGTH ||
    typeof input.selected !== "boolean"
  )
    return galleryJson({ error: "invalid_input" }, 400);

  const result = await setPhotoSelected(
    token,
    galleryCookie(request),
    input.photoId,
    input.selected,
    new Date(),
    {
      repositories: contentRepositories(),
      gateway: paymentGatewayFromEnv(),
    },
  );
  switch (result.kind) {
    case "saved":
      return galleryJson(result.selection);
    case "photo_not_found":
      return galleryJson({ error: "not_found" }, 404);
    case "order_paid":
      return galleryJson({ error: "order_paid" }, 409);
    default:
      return galleryRefusal(result.kind);
  }
}

const notAllowed = galleryNotAllowed("GET, PUT");
export { notAllowed as POST, notAllowed as PATCH, notAllowed as DELETE };
