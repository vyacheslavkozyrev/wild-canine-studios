import { contentRepositories } from "../../../site/content";
import { galleryGuard } from "../gallery-endpoint";
import { emailService } from "../book/book-endpoint";
import { adminJson } from "./admin-endpoint";

// What the admin gallery routes share (F-18 AC-001, AC-002, AC-005, AC-040, AC-044): the
// dependencies of the server functions and the answer to their codes. A route checks the
// shape of the request only; every rule is the server function's. No answer holds anything
// but the one-time password and link the admin page shows once, and nothing is logged.

/** The path segments of a gallery route. */
export interface GalleryRouteContext {
  readonly params: Promise<{ id: string }>;
}

/** What the publish and access-change functions are given. */
export function galleryContext() {
  return {
    repositories: contentRepositories(),
    email: emailService(),
    now: new Date(),
    by: "admin",
    siteUrl: process.env["SITE_URL"] || undefined,
    guard: galleryGuard(),
  };
}

/**
 * The answer to a gallery function's result: 404 `not_found`; 409 for a refusal by the state
 * of the gallery or the booking; 400 for a refused input (`core`'s code and path); 503 for
 * `not_configured` and `unavailable`. A code the table does not know is 503, never a guess.
 */
export function galleryResult(
  outcome:
    | { readonly ok: true; readonly value: unknown }
    | {
        readonly ok: false;
        readonly error: {
          readonly code: string;
          readonly path?: unknown;
          readonly block?: unknown;
        };
      },
): Response {
  if (outcome.ok) return adminJson(outcome.value);
  const { code, path, block } = outcome.error;
  switch (code) {
    case "not_found":
      return adminJson({ error: code }, 404);
    case "already_published":
    case "not_published":
    case "closed":
    case "wrong_link":
    case "password_not_held":
    case "conflict":
      return adminJson({ error: code }, 409);
    case "not_publishable":
      return adminJson({ error: code, block }, 409);
    case "not_configured":
    case "unavailable":
      return adminJson({ error: code }, 503);
    case "invalid_input":
      return adminJson({ error: code }, 400);
    default:
      return adminJson(
        { error: code, ...(path === undefined ? {} : { path }) },
        path === undefined ? 503 : 400,
      );
  }
}
