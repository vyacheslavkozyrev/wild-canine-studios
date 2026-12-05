import { ContentReadError } from "../../site/content";

/** The methods the public read endpoints answer; Next.js answers `HEAD` from `GET`. */
const ALLOWED_METHODS = "GET, HEAD";

/** Lets a browser keep the public data for five minutes (F-06 AC-005). */
const CACHE_CONTROL = "public, max-age=300";

/** A JSON response of a public read endpoint, cacheable by the browser. */
export function publicJson(body: unknown): Response {
  return Response.json(body, {
    headers: { "Cache-Control": CACHE_CONTROL },
  });
}

/**
 * The JSON of `read`, or 503 with the failed read's code and no detail
 * (F-07 AC-022), never cached; the read logs the document type and the code.
 */
export async function contentJson(
  read: () => Promise<unknown>,
): Promise<Response> {
  try {
    return publicJson(await read());
  } catch (error) {
    if (!(error instanceof ContentReadError)) throw error;
    return Response.json(
      { error: error.error.code },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

/** The answer to any method other than `GET` and `HEAD` (F-06 AC-005). */
export function methodNotAllowed(): Response {
  return new Response(null, {
    status: 405,
    headers: { Allow: ALLOWED_METHODS },
  });
}
