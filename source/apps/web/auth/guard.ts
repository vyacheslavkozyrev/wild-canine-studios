import { adminSignInDecision } from "@wcs/core";
import type { AuthOptions, Session } from "next-auth";
import { getServerSession } from "next-auth/next";
import { redirect } from "next/navigation";
import {
  ADMIN_SIGN_IN_PATH,
  adminAuthConfig,
  type AdminAuthConfig,
} from "./config";

type Env = Readonly<Record<string, string | undefined>>;

/** Reads the Auth.js session of the current request. */
export type SessionReader = (options: AuthOptions) => Promise<Session | null>;

/** Where the guard reads the environment and the session; tests pass fakes. */
export interface GuardSources {
  readonly env?: Env;
  readonly readSession?: SessionReader;
}

export type AdminSession =
  | {
      readonly status: "admin";
      /** The Google account's name, shown in the frame; never logged. */
      readonly name: string | null;
    }
  | { readonly status: "none" }
  | {
      readonly status: "not_configured";
      readonly variable: Extract<AdminAuthConfig, { ok: false }>["variable"];
    };

const ADMIN_ROOT = "/admin";

const readServerSession: SessionReader = (options) => getServerSession(options);

/**
 * The configuration from the environment; when configured it also sets
 * Auth.js v4's `NEXTAUTH_URL` from `AUTH_URL`, so reading a session never
 * depends on the sign-in route having run first. A missing variable is
 * logged by its name only (AC-005, AC-006).
 */
function configure(env: Env): AdminAuthConfig {
  const config = adminAuthConfig(env);
  if (!config.ok) {
    console.error(`admin sign-in not configured: ${config.variable} missing`);
    return config;
  }
  process.env.NEXTAUTH_URL = config.url;
  return config;
}

async function sessionFor(
  config: Extract<AdminAuthConfig, { ok: true }>,
  readSession: SessionReader,
  env: Env,
): Promise<AdminSession> {
  let session: Session | null;
  try {
    session = await readSession(config.options);
  } catch {
    console.error("admin session error: unreadable");
    return { status: "none" };
  }
  if (session === null) return { status: "none" };
  // The session exists only after a verified sign-in, so only the address
  // is checked again: a changed `ADMIN_EMAIL` ends it (AC-010).
  const decision = adminSignInDecision({
    email: session.user?.email,
    emailVerified: true,
    allowedEmail: env.ADMIN_EMAIL,
  });
  if (!decision.accepted) {
    console.warn(`admin session refused: ${decision.reason}`);
    return { status: "none" };
  }
  const name = session.user?.name;
  return { status: "admin", name: typeof name === "string" ? name : null };
}

/**
 * The admin session of the current request: `admin` only when its email
 * still equals `ADMIN_EMAIL` (F-08 AC-010), `not_configured` while a
 * sign-in variable is missing (AC-005).
 */
export async function adminSession(
  sources: GuardSources = {},
): Promise<AdminSession> {
  const env = sources.env ?? process.env;
  const config = configure(env);
  if (!config.ok) {
    return { status: "not_configured", variable: config.variable };
  }
  return sessionFor(config, sources.readSession ?? readServerSession, env);
}

function hasControlCharacter(value: string): boolean {
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

/**
 * The page's "return to" value: a path under `/admin` (not the sign-in page
 * itself), never another site, `//host`, a scheme or a public page;
 * anything else is the dashboard (F-08 AC-004).
 */
export function safeReturnTo(value: unknown): string {
  if (typeof value !== "string") return ADMIN_ROOT;
  if (!value.startsWith("/") || value.startsWith("//")) return ADMIN_ROOT;
  // A backslash or a control character can turn a path into another host.
  if (value.includes("\\") || hasControlCharacter(value)) return ADMIN_ROOT;
  const base = "http://admin.invalid";
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    return ADMIN_ROOT;
  }
  if (url.origin !== base) return ADMIN_ROOT;
  const underAdmin =
    url.pathname === ADMIN_ROOT || url.pathname.startsWith(`${ADMIN_ROOT}/`);
  // `/admin/sign-in/` is the sign-in page too.
  const signIn = url.pathname.replace(/\/+$/, "") === ADMIN_SIGN_IN_PATH;
  if (!underAdmin || signIn) return ADMIN_ROOT;
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * Guards an admin page: a visitor with no admin session is sent to the
 * sign-in page with the asked-for path as `returnTo` (AC-008, AC-010).
 * Returns the session, or `not_configured` for the not-set-up page (AC-005).
 */
export async function requireAdminPage(
  path: string,
  sources: GuardSources = {},
): Promise<Exclude<AdminSession, { status: "none" }>> {
  const session = await adminSession(sources);
  if (session.status !== "none") return session;
  const returnTo = encodeURIComponent(safeReturnTo(path));
  redirect(`${ADMIN_SIGN_IN_PATH}?returnTo=${returnTo}`);
}

/** Methods that only read; every other method changes something (AC-011). */
const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** The one answer that keeps its own value instead of plain `no-store`. */
export const PRIVATE_NO_STORE = "private, no-store";

function noStore(response: Response): Response {
  const headers = new Headers(response.headers);
  // An admin image keeps the "private" a handler gave it (F-10 AC-018).
  if (headers.get("Cache-Control") !== PRIVATE_NO_STORE) {
    headers.set("Cache-Control", "no-store");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function errorAnswer(error: string, status: number): Response {
  return Response.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export type AdminRouteHandler<Context> = (
  request: Request,
  context: Context,
  session: Extract<AdminSession, { status: "admin" }>,
) => Promise<Response>;

/**
 * Wraps an admin route handler: 503 `not_configured` while a sign-in
 * variable is missing, 403 `forbidden_origin` for a change without the
 * site's own `Origin`, 401 `unauthenticated` without an admin session; the
 * handler runs only for the admin; a handler that throws answers 500
 * `internal_error`, logged by code only. Every answer is `no-store`
 * (F-08 AC-005, AC-006, AC-009, AC-010, AC-011, AC-012).
 */
export function withAdminRoute<Context>(
  handler: AdminRouteHandler<Context>,
  sources: GuardSources = {},
): (request: Request, context: Context) => Promise<Response> {
  return async (request, context) => {
    const env = sources.env ?? process.env;
    const config = configure(env);
    if (!config.ok) return errorAnswer(config.error, 503);
    if (
      !READ_METHODS.has(request.method) &&
      request.headers.get("origin") !== config.url
    ) {
      console.warn("admin route refused: forbidden_origin");
      return errorAnswer("forbidden_origin", 403);
    }
    const session = await sessionFor(
      config,
      sources.readSession ?? readServerSession,
      env,
    );
    if (session.status !== "admin") {
      return errorAnswer("unauthenticated", 401);
    }
    let response: Response;
    try {
      response = await handler(request, context, session);
    } catch {
      // The error's message can hold the request's data; it is not logged.
      console.error("admin route error: internal_error");
      return errorAnswer("internal_error", 500);
    }
    return noStore(response);
  };
}
