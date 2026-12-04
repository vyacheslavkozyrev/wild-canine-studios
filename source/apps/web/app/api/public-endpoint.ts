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

/** The answer to any method other than `GET` and `HEAD` (F-06 AC-005). */
export function methodNotAllowed(): Response {
  return new Response(null, {
    status: 405,
    headers: { Allow: ALLOWED_METHODS },
  });
}
