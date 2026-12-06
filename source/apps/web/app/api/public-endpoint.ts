import {
  POLICY_IDS,
  type PolicyId,
  type PolicyVersionDocument,
} from "@wcs/core";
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

/** The answer to an unknown id or version, or a draft (F-07 AC-021); not
 * cached, so a version published later is found at once. */
export function notFoundJson(): Response {
  return Response.json(
    { error: "not_found" },
    { status: 404, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * The JSON of `read`, 404 when it finds nothing (`null` or `not_found`), or
 * 503 with the failed read's code and no detail (F-07 AC-022), never cached;
 * the read logs the document type and the code.
 */
export async function contentJson(
  read: () => Promise<unknown>,
): Promise<Response> {
  try {
    const body = await read();
    return body === null ? notFoundJson() : publicJson(body);
  } catch (error) {
    if (!(error instanceof ContentReadError)) throw error;
    if (error.error.code === "not_found") return notFoundJson();
    return Response.json(
      { error: error.error.code },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

/** One of the eight policies; any other id is answered 404 without a read. */
export function isPolicyId(value: string): value is PolicyId {
  return (POLICY_IDS as readonly string[]).includes(value);
}

/** The public fields of a policy version (F-07 AC-021), picked by name;
 * `null` (none found) stays `null`, a 404. */
export function policyJson(policy: PolicyVersionDocument | null) {
  if (policy === null) return null;
  return {
    id: policy.policyId,
    version: policy.version,
    legalReview: policy.legalReview,
    title: { en: policy.title.en, es: policy.title.es },
    body: { en: policy.body.en, es: policy.body.es },
    publishedAt: policy.publishedAt,
  };
}

/** The answer to any method other than `GET` and `HEAD` (F-06 AC-005). */
export function methodNotAllowed(): Response {
  return new Response(null, {
    status: 405,
    headers: { Allow: ALLOWED_METHODS },
  });
}
