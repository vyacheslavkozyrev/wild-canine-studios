import { adminSignInDecision } from "@wcs/core";
import type { AuthOptions, LoggerInstance } from "next-auth";
import GoogleProvider from "next-auth/providers/google";

/** The variables without which nobody can sign in (F-08 AC-005). */
export const ADMIN_AUTH_VARIABLES = [
  "ADMIN_EMAIL",
  "AUTH_SECRET",
  "AUTH_GOOGLE_ID",
  "AUTH_GOOGLE_SECRET",
] as const;

export type AdminAuthVariable = (typeof ADMIN_AUTH_VARIABLES)[number];

export type AdminAuthConfig =
  | {
      readonly ok: true;
      readonly options: AuthOptions;
      /** The site's address (`AUTH_URL`), Auth.js's `NEXTAUTH_URL`. */
      readonly url: string;
    }
  | {
      readonly ok: false;
      readonly error: "not_configured";
      /** The name of the missing or invalid variable, never a value. */
      readonly variable: AdminAuthVariable | "AUTH_URL";
    };

const DAY_SECONDS = 24 * 60 * 60;

/**
 * The session lasts 30 days from the last visit (D8, AC-014). With JWT
 * sessions Auth.js v4 re-issues the cookie on every read of the session;
 * `updateAge` takes effect only for database sessions.
 */
export const SESSION_MAX_AGE_SECONDS = 30 * DAY_SECONDS;
export const SESSION_UPDATE_AGE_SECONDS = DAY_SECONDS;

/** The admin sign-in page; Auth.js's sign-in and error pages (AC-003). */
export const ADMIN_SIGN_IN_PATH = "/admin/sign-in";

/** Auth.js's own default address when `AUTH_URL` is not set (local runs). */
const LOCAL_URL = "http://localhost:3000";

export type SignInErrorCode = "refused" | "failed";

/**
 * The message the sign-in page shows for its `error` parameter: `refused`
 * for an account that may not sign in, `failed` for any other error Auth.js
 * reports (a cancelled or failed Google sign-in), none without one (AC-003).
 */
export function signInErrorCode(
  error: string | null | undefined,
): SignInErrorCode | null {
  if (error === null || error === undefined || error === "") return null;
  return error === "refused" || error === "AccessDenied" ? "refused" : "failed";
}

/** Auth.js's codes are upper-case constants; anything else is not logged. */
function logCode(code: string): string {
  return /^[A-Z][A-Z0-9_]*$/.test(code) ? code : "UNKNOWN";
}

/**
 * Writes Auth.js's code only, never its metadata, which can hold the
 * profile, a token or a secret (AC-006).
 */
const logger: Partial<LoggerInstance> = {
  error: (code) => console.error(`admin auth error: ${logCode(code)}`),
  warn: (code) => console.warn(`admin auth warning: ${logCode(code)}`),
  debug: () => undefined,
};

function valueOf(
  env: Readonly<Record<string, string | undefined>>,
  name: string,
): string {
  return env[name]?.trim() ?? "";
}

function siteUrl(value: string): URL | null {
  if (value === "") return new URL(LOCAL_URL);
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/**
 * The Auth.js configuration of the admin sign-in from the environment, or
 * `not_configured` naming the first missing variable (F-08 D1, AC-005).
 */
export function adminAuthConfig(
  env: Readonly<Record<string, string | undefined>>,
): AdminAuthConfig {
  for (const variable of ADMIN_AUTH_VARIABLES) {
    if (valueOf(env, variable) === "") {
      return { ok: false, error: "not_configured", variable };
    }
  }
  const url = siteUrl(valueOf(env, "AUTH_URL"));
  if (url === null) {
    return { ok: false, error: "not_configured", variable: "AUTH_URL" };
  }
  const adminEmail = valueOf(env, "ADMIN_EMAIL");
  const secure = url.protocol === "https:";
  const options: AuthOptions = {
    secret: valueOf(env, "AUTH_SECRET"),
    providers: [
      GoogleProvider({
        clientId: valueOf(env, "AUTH_GOOGLE_ID"),
        clientSecret: valueOf(env, "AUTH_GOOGLE_SECRET"),
      }),
    ],
    session: {
      strategy: "jwt",
      maxAge: SESSION_MAX_AGE_SECONDS,
      updateAge: SESSION_UPDATE_AGE_SECONDS,
    },
    useSecureCookies: secure,
    cookies: {
      sessionToken: {
        name: `${secure ? "__Secure-" : ""}next-auth.session-token`,
        options: { httpOnly: true, sameSite: "lax", path: "/", secure },
      },
    },
    pages: { signIn: ADMIN_SIGN_IN_PATH, error: ADMIN_SIGN_IN_PATH },
    callbacks: {
      // A refusal creates no session and lands on the sign-in page; the log
      // names the reason code only, never an address (AC-002, AC-003, AC-006).
      signIn({ profile }) {
        const decision = adminSignInDecision({
          email: profile?.email,
          emailVerified:
            profile !== undefined && "email_verified" in profile
              ? profile.email_verified
              : undefined,
          allowedEmail: adminEmail,
        });
        if (decision.accepted) return true;
        console.warn(`admin sign-in refused: ${decision.reason}`);
        return `${ADMIN_SIGN_IN_PATH}?error=refused`;
      },
    },
    logger,
  };
  return { ok: true, options, url: url.origin };
}
