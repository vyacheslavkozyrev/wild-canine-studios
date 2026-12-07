import { portfolioImage } from "../../../../../../site/content";
import { methodNotAllowed } from "../../../../public-endpoint";

/** A photo version never changes, so a browser may keep it for a year. */
const IMMUTABLE = "public, max-age=31536000, immutable";

interface Params {
  params: Promise<{ id: string; size: string }>;
}

/**
 * A published photo's web size or thumbnail (F-10 AC-008, AC-009): 404 for an
 * unknown id, a size other than `web` and `thumb` (the original included), a
 * version that is not current and an unpublished photo; 503 without caching
 * headers when the store cannot be read. The log line holds the code only.
 */
export async function GET(request: Request, { params }: Params) {
  const { id, size } = await params;
  const version = new URL(request.url).searchParams.get("v") ?? "";
  const result = await portfolioImage(id, size, version);
  if (result.ok) {
    return new Response(Uint8Array.from(result.value), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": IMMUTABLE,
      },
    });
  }
  if (result.error.code === "not_found") {
    return Response.json(
      { error: "not_found" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  console.error("portfolio image read failed: unavailable");
  return Response.json(
    { error: "unavailable" },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}

export const POST = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
export const OPTIONS = methodNotAllowed;
