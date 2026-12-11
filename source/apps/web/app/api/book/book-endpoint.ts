import type { ReleaseChoice } from "@wcs/core";
import {
  createContentReader,
  createEmailService,
  createEmailTemplateReader,
  createReleaseCopyQueue,
  createRequestGuard,
  sendRequestEmails,
  type AdultSigningLink,
  type RequestGuard,
  type RequestSessionResult,
  type SessionReceipt,
} from "@wcs/server";
import { contentRepositories } from "../../../site/content";

// What the two booking routes share (F-14 AC-021, AC-035, AC-036): the one
// request guard, the reading of a small JSON body, the client address and the
// answers. A route only wraps the server functions (decision 30). Nothing here
// logs: a body, an address and a referral code are never written to a log.

/** The largest body of the booking routes (AC-036). */
export const MAX_BODY_BYTES = 32 * 1024;

const GUARD_KEY = Symbol.for("wcs.booking.requestGuard");

type GuardHolder = { [GUARD_KEY]?: RequestGuard<SessionReceipt> };

/**
 * The single guard of the process, shared by both routes: its limits live in
 * the memory of the single replica (decision 13). It is kept on `globalThis`
 * so every bundle of a route reaches the same one.
 */
export function requestGuard(): RequestGuard<SessionReceipt> {
  const holder = globalThis as GuardHolder;
  holder[GUARD_KEY] ??= createRequestGuard<SessionReceipt>(() => new Date());
  return holder[GUARD_KEY];
}

/** A JSON answer of a booking route, never cached. */
export function bookJson(body: unknown, status = 200, headers = {}): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

/**
 * The visitor's address from the proxy header: the last entry of
 * `X-Forwarded-For`, which the trusted proxy appended (earlier entries come
 * from the client), without a port. Used only for the rate limit.
 */
export function clientAddress(request: Request): string {
  const header = request.headers.get("x-forwarded-for") ?? "";
  const last = header.split(",").at(-1)?.trim() ?? "";
  if (last === "") return "unknown";
  const bracketed = /^\[([^\]]+)\](?::\d+)?$/.exec(last);
  if (bracketed?.[1] !== undefined) return bracketed[1];
  return /^[^:]+:\d+$/.test(last) ? (last.split(":")[0] ?? last) : last;
}

export type JsonBody =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly response: Response };

const tooLarge = (): JsonBody => ({
  ok: false,
  response: bookJson({ error: "too_large" }, 413),
});

const invalidJson = (): JsonBody => ({
  ok: false,
  response: bookJson({ error: "invalid_json" }, 400),
});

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
 * The request's JSON: 415 `invalid_json` for another content type, 413
 * `too_large` past 32 KiB (decided from the declared length first, and again
 * while reading), 400 `invalid_json` for a body that is not JSON (AC-036).
 */
export async function readBookingBody(request: Request): Promise<JsonBody> {
  const type = request.headers.get("content-type") ?? "";
  if (!/^application\/json\s*(;|$)/i.test(type)) {
    return { ok: false, response: bookJson({ error: "invalid_json" }, 415) };
  }
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) {
    return tooLarge();
  }
  const text = await limitedText(request);
  if (text === null) return tooLarge();
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return invalidJson();
  }
}

/** The email service over the stored templates and the studio settings. */
export function emailService() {
  const repositories = contentRepositories();
  return createEmailService({
    templates: createEmailTemplateReader(repositories),
    content: createContentReader(repositories),
    allowLocalhost: process.env.NODE_ENV !== "production",
  });
}

/** The context of `requestSession`, with the two emails of a stored request. */
export function sessionContext(address: string) {
  const repositories = contentRepositories();
  return {
    repositories,
    guard: requestGuard(),
    queue: createReleaseCopyQueue(process.env),
    address,
    now: new Date(),
    onStored: async (
      booking: Parameters<typeof sendRequestEmails>[0],
      adults: readonly AdultSigningLink[],
      choice: ReleaseChoice,
    ) => {
      const services = await createContentReader(repositories).activeServices();
      await sendRequestEmails(
        booking,
        services.ok ? services.value : [],
        { email: emailService(), repositories },
        { choice, adults },
      );
    },
  };
}

/**
 * The answer to a request: 200 with the receipt; 429 `rate_limited`; 409
 * `slot_taken` or `text_changed`; 503 `unavailable`; 400 with `core`'s code and field path,
 * never the value (AC-021, AC-035, AC-036).
 */
export function sessionResponse(result: RequestSessionResult): Response {
  if (result.ok) return bookJson(result.value);
  const { error } = result;
  if (error.code === "rate_limited") {
    return bookJson({ error: error.code }, 429, { "Retry-After": "3600" });
  }
  if (error.code === "slot_taken") return bookJson({ error: error.code }, 409);
  if (error.code === "unavailable") {
    return bookJson({ error: error.code }, 503);
  }
  // The release text shown is no longer the published one (F-15 AC-042).
  if (error.code === "text_changed")
    return bookJson({ error: error.code }, 409);
  const path = "path" in error && error.path ? { path: error.path } : {};
  return bookJson({ error: error.code, ...path }, 400);
}

/** The answer to any method other than `POST`. */
export function postOnly(): Response {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
