import type { DomainError } from "@wcs/core";
import {
  createContentChanges,
  createContentReader,
  type ReadError,
} from "@wcs/server";
import { withAdminRoute } from "../../../auth/guard";
import { contentRepositories } from "../../../site/content";
import { revalidateContent } from "../../../site/revalidate";

// What the admin routes share (F-08 AC-042, AC-043): the read and change
// functions, the reading of a JSON body and the answers. A route checks the
// body's shape only; every rule is `core`'s, through the change function.

/** The largest body an admin route reads (AC-043). */
export const MAX_BODY_BYTES = 256 * 1024;

/** A JSON answer of an admin route, never cached. */
export function adminJson(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

/** The read and change functions over the site's repositories; the changes
 * revalidate the public pages they touch (F-07 AC-013). */
export function adminContent() {
  const repositories = contentRepositories();
  return {
    reader: createContentReader(repositories),
    changes: createContentChanges(repositories, revalidateContent),
  };
}

/** The current time, as a change function stores it. */
export function currentTime(): string {
  return new Date().toISOString();
}

type Outcome =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly error: ReadError | DomainError };

/**
 * The answer to a read or a change: 200 with the document; 404 for
 * `not_found`; 503 with the code alone for `unavailable` and
 * `invalid_document`, logged by document type and code; 400 with `core`'s
 * code and field path for refused input, never the value (AC-043).
 */
export function adminResult(outcome: Outcome): Response {
  if (outcome.ok) return adminJson(outcome.value);
  const { error } = outcome;
  if (error.code === "not_found") return adminJson({ error: "not_found" }, 404);
  if ("documentType" in error) {
    console.error(`admin content error: ${error.documentType} ${error.code}`);
    return adminJson({ error: error.code }, 503);
  }
  const path = error.path === undefined ? {} : { path: error.path };
  return adminJson({ error: error.code, ...path }, 400);
}

export type JsonBody =
  | { readonly ok: true; readonly value: Readonly<Record<string, unknown>> }
  | { readonly ok: false; readonly response: Response };

const tooLarge = (): JsonBody => ({
  ok: false,
  response: adminJson({ error: "too_large" }, 413),
});

/** The body as text, or `null` once it passes `MAX_BODY_BYTES`. */
async function limitedText(request: Request): Promise<string | null> {
  if (request.body === null) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

/**
 * The request's JSON object: 413 `too_large` past 256 KB, 400 `invalid_json`
 * for a body that is not JSON, 400 `invalid_input` for JSON that is not an
 * object (AC-043). Nothing is read past the limit.
 */
export async function readJsonBody(request: Request): Promise<JsonBody> {
  const length = Number(request.headers.get("content-length"));
  if (length > MAX_BODY_BYTES) return tooLarge();
  const text = await limitedText(request);
  if (text === null) return tooLarge();
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, response: adminJson({ error: "invalid_json" }, 400) };
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ok: false, response: adminJson({ error: "invalid_input" }, 400) };
  }
  return { ok: true, value: value as Record<string, unknown> };
}

/** The answer to a method the route does not serve, after the guard. */
export function adminMethodNotAllowed(allow: string) {
  return withAdminRoute<unknown>(
    async () => new Response(null, { status: 405, headers: { Allow: allow } }),
  );
}
