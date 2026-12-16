import {
  GALLERY_COOKIE_NAME,
  createGalleryAttemptGuard,
  type GalleryAttemptGuard,
} from "@wcs/server";

// The one wrong-password guard of the gallery (F-18 AC-024, AC-040): its counts live in the
// memory of the single replica (decision 13), so the password change and the client's
// unlock must reach the same one. Like the booking guard it is kept on `globalThis`, so
// every bundle of a route shares it. Nothing here logs.

const GUARD_KEY = Symbol.for("wcs.gallery.attemptGuard");

type GuardHolder = { [GUARD_KEY]?: GalleryAttemptGuard };

/** The single guard of the process. */
export function galleryGuard(): GalleryAttemptGuard {
  const holder = globalThis as GuardHolder;
  holder[GUARD_KEY] ??= createGalleryAttemptGuard(() => new Date());
  return holder[GUARD_KEY];
}

/** The headers every client gallery answer carries (F-18 AC-011): never cached, never indexed. */
export const GALLERY_HEADERS = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
} as const;

/** A JSON answer of a client gallery route. */
export function galleryJson(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return Response.json(body, {
    status,
    headers: { ...GALLERY_HEADERS, ...headers },
  });
}

/** The one answer to a preview that cannot be served, whatever the reason (F-18 AC-011). */
export function galleryNotFound(): Response {
  return galleryJson({ error: "not_found" }, 404);
}

/** The value of one cookie in the request's `Cookie` header. */
export function requestCookie(
  request: Request,
  name: string,
): string | undefined {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name)
      return part.slice(at + 1).trim();
  }
  return undefined;
}

/** The unlock cookie of the request, if any. */
export function galleryCookie(request: Request): string | undefined {
  return requestCookie(request, GALLERY_COOKIE_NAME);
}

/** The answer to a request that the link, the cookie or the gallery's state refuses (F-19 AC-027). */
export function galleryRefusal(
  kind: "locked" | "unknown_link" | "closed" | "unavailable",
): Response {
  switch (kind) {
    case "locked":
      return galleryJson({ error: "locked" }, 403);
    case "unknown_link":
      return galleryJson({ error: "not_found" }, 404);
    case "closed":
      return galleryJson({ error: "closed" }, 410);
    default:
      return galleryJson({ error: "unavailable" }, 503);
  }
}

/** The 405 of a route that takes only `allow`. */
export function galleryNotAllowed(allow: string): () => Response {
  return () =>
    new Response(null, {
      status: 405,
      headers: { ...GALLERY_HEADERS, Allow: allow },
    });
}

/**
 * The answer to a download (F-20 AC-005, AC-006, AC-007, AC-021): the short-lived link in
 * JSON, which the client then opens; 403 `locked`, 409 `not_paid`, 410 `closed`, 404
 * `not_found`, 404 `photo_missing` (the original is gone, AC-009), 503 `unavailable`. No answer holds an id, a name or a gallery link.
 */
export function galleryDownloadResult(
  result:
    | { readonly kind: "link"; readonly url: string }
    | {
        readonly kind:
          | "locked"
          | "not_paid"
          | "closed"
          | "not_found"
          | "photo_missing"
          | "unavailable";
      },
): Response {
  switch (result.kind) {
    case "link":
      return galleryJson({ url: result.url });
    case "not_paid":
      return galleryJson({ error: "not_paid" }, 409);
    case "photo_missing":
      return galleryJson({ error: "photo_missing" }, 404);
    case "not_found":
      return galleryRefusal("unknown_link");
    default:
      return galleryRefusal(result.kind);
  }
}
