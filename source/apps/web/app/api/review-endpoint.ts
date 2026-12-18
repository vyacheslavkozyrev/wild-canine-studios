import {
  createReviewSubmitGuard,
  type ReviewAdminResult,
  type ReviewSubmitGuard,
} from "@wcs/server";
import { adminJson } from "./admin/admin-endpoint";

// What the review routes share (F-22 AC-018, AC-020, AC-024): the one submit guard of the
// process and the answer to an admin change. No answer holds a token, a name or a text.

const GUARD_KEY = Symbol.for("wcs.review.submitGuard");

type GuardHolder = { [GUARD_KEY]?: ReviewSubmitGuard };

/** The single submit guard: its counts live in the memory of the one replica, shared by every bundle. */
export function reviewGuard(): ReviewSubmitGuard {
  const holder = globalThis as GuardHolder;
  holder[GUARD_KEY] ??= createReviewSubmitGuard(() => new Date());
  return holder[GUARD_KEY];
}

/** The headers every public review answer carries: never cached, never indexed. */
export const REVIEW_HEADERS = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
} as const;

/** A JSON answer of the public review route. */
export function reviewJson(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return Response.json(body, {
    status,
    headers: { ...REVIEW_HEADERS, ...headers },
  });
}

/**
 * The answer to an admin review change: 404 `not_found`; 409 `transition_not_allowed`;
 * 400 for a refused input (the code and path); 503 for anything else.
 */
export function reviewChangeResult(
  outcome: ReviewAdminResult<unknown>,
  body: unknown,
): Response {
  if (outcome.ok) return adminJson(body);
  const { code } = outcome.error;
  const path = "path" in outcome.error ? outcome.error.path : undefined;
  switch (code) {
    case "not_found":
      return adminJson({ error: code }, 404);
    case "transition_not_allowed":
      return adminJson({ error: code }, 409);
    case "unavailable":
      return adminJson({ error: code }, 503);
    default:
      return Array.isArray(path)
        ? adminJson({ error: code, path }, 400)
        : adminJson({ error: "unavailable" }, 503);
  }
}
