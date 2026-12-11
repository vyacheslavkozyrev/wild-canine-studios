import { createReleaseCopyQueue, signRelease } from "@wcs/server";
import {
  bookJson,
  clientAddress,
  emailService,
  postOnly,
  readBookingBody,
  requestGuard,
} from "../../book/book-endpoint";
import { contentRepositories } from "../../../../site/content";

export const dynamic = "force-dynamic";

interface TokenContext {
  readonly params: Promise<{ token: string }>;
}

/**
 * The signing of another adult (F-15 AC-021, AC-042): the body is read as the
 * booking form's is, `core` checks every field, the token is the path's and is
 * never logged, and no cookie is set. Every link that cannot be used is the
 * same 410 `closed`.
 */
export async function POST(
  request: Request,
  context: TokenContext,
): Promise<Response> {
  const body = await readBookingBody(request);
  if (!body.ok) return body.response;
  const { token } = await context.params;
  try {
    const result = await signRelease(token, body.value, {
      repositories: contentRepositories(),
      guard: requestGuard(),
      address: clientAddress(request),
      now: new Date(),
      queue: createReleaseCopyQueue(process.env),
      email: emailService(),
    });
    if (result.ok) return bookJson(result.value);
    const { error } = result;
    if (error.code === "closed") return bookJson({ error: "closed" }, 410);
    if (error.code === "rate_limited") {
      return bookJson({ error: error.code }, 429, { "Retry-After": "3600" });
    }
    if (error.code === "text_changed") {
      return bookJson({ error: error.code }, 409);
    }
    if (error.code === "unavailable") {
      return bookJson({ error: error.code }, 503);
    }
    const path = "path" in error && error.path ? { path: error.path } : {};
    return bookJson({ error: error.code, ...path }, 400);
  } catch {
    return bookJson({ error: "unavailable" }, 503);
  }
}

export const GET = postOnly;
export const PUT = postOnly;
export const PATCH = postOnly;
export const DELETE = postOnly;
