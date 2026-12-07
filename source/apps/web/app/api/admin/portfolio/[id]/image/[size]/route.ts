import {
  PRIVATE_NO_STORE,
  withAdminRoute,
} from "../../../../../../../auth/guard";
import { adminPortfolioImage } from "../../../../../../../site/content";
import { adminJson, adminMethodNotAllowed } from "../../../../admin-endpoint";

interface ImageContext {
  readonly params: Promise<{ id: string; size: string }>;
}

/**
 * A photo's web size or thumbnail for the admin, published or not (F-10
 * AC-018): 404 for an unknown id, a size other than `web` and `thumb` (the
 * original included) and a version that is not current; 503 when the store
 * cannot be read, logged by code only. Never cached by a shared cache.
 */
export const GET = withAdminRoute<ImageContext>(async (request, context) => {
  const { id, size } = await context.params;
  const version = new URL(request.url).searchParams.get("v") ?? "";
  const result = await adminPortfolioImage(id, size, version);
  if (result.ok) {
    return new Response(Uint8Array.from(result.value), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": PRIVATE_NO_STORE,
      },
    });
  }
  if (result.error.code === "not_found") {
    return adminJson({ error: "not_found" }, 404);
  }
  console.error("admin portfolio image read failed: unavailable");
  return adminJson({ error: "unavailable" }, 503);
});

const notAllowed = adminMethodNotAllowed("GET");
export {
  notAllowed as POST,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
