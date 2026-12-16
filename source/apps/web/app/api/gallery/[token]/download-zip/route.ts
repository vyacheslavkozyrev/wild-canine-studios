import { createDeliveryStore, downloadZip } from "@wcs/server";
import { contentRepositories } from "../../../../../site/content";
import {
  galleryCookie,
  galleryDownloadResult,
  galleryNotAllowed,
} from "../../../gallery-endpoint";

export const dynamic = "force-dynamic";

/** A short-lived link to the zip of every delivered photo (F-20 AC-006, AC-007, AC-021). */
export async function POST(
  request: Request,
  ctx: { params: Promise<{ token: string }> },
): Promise<Response> {
  const { token } = await ctx.params;
  return galleryDownloadResult(
    await downloadZip(token, galleryCookie(request), new Date(), {
      repositories: contentRepositories(),
      store: createDeliveryStore(process.env),
    }),
  );
}

const notAllowed = galleryNotAllowed("POST");
export {
  notAllowed as GET,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
};
