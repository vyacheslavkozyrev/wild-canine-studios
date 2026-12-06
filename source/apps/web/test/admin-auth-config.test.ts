// @vitest-environment node
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AuthOptions, Profile } from "next-auth";
import { encode } from "next-auth/jwt";
import { getServerSession } from "next-auth/next";
import type { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as route from "../app/api/auth/[...nextauth]/route";
import {
  ADMIN_AUTH_VARIABLES,
  ADMIN_SIGN_IN_PATH,
  adminAuthConfig,
  signInErrorCode,
} from "../auth/config";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

// Fixed values that look like secrets, so a test can see that none is logged.
const env = {
  ADMIN_EMAIL: "Owner@Example.com",
  AUTH_SECRET: "secret-value-for-tests-only-0123456789",
  AUTH_GOOGLE_ID: "google-client-id-value",
  AUTH_GOOGLE_SECRET: "google-client-secret-value",
  AUTH_URL: "https://wildcaninestudios.com",
};
const values = Object.values(env);

function options(overrides: Record<string, string | undefined> = {}) {
  const config = adminAuthConfig({ ...env, ...overrides });
  if (!config.ok) throw new Error(`not configured: ${config.variable}`);
  return config.options;
}

function captureLog() {
  const lines: string[] = [];
  const write = (...args: unknown[]) => {
    lines.push(args.map(String).join(" "));
  };
  vi.spyOn(console, "error").mockImplementation(write);
  vi.spyOn(console, "warn").mockImplementation(write);
  vi.spyOn(console, "log").mockImplementation(write);
  return lines;
}

function expectNoSecret(lines: string[], extra: string[] = []) {
  const text = lines.join("\n").toLowerCase();
  for (const value of [...values, ...extra]) {
    expect(text).not.toContain(value.toLowerCase());
  }
}

async function signIn(profile: Profile & { email_verified?: unknown }) {
  const callback = options().callbacks?.signIn;
  if (callback === undefined) throw new Error("no signIn callback");
  return callback({
    user: { id: "1" },
    account: null,
    profile,
  });
}

describe("F-08 admin sign-in configuration", () => {
  it.each(ADMIN_AUTH_VARIABLES)(
    "F-08 AC-005 is not configured without %s, naming it",
    (variable) => {
      for (const missing of [undefined, "", "  "]) {
        expect(adminAuthConfig({ ...env, [variable]: missing })).toEqual({
          ok: false,
          error: "not_configured",
          variable,
        });
      }
    },
  );

  it("F-08 AC-005 refuses an AUTH_URL that is not an http or https address", () => {
    for (const url of ["not a url", "ftp://wildcaninestudios.com"]) {
      expect(adminAuthConfig({ ...env, AUTH_URL: url })).toEqual({
        ok: false,
        error: "not_configured",
        variable: "AUTH_URL",
      });
    }
  });

  it("F-08 AC-005 is configured with the four variables, AUTH_URL defaulting to localhost", () => {
    const config = adminAuthConfig({ ...env, AUTH_URL: undefined });
    expect(config.ok).toBe(true);
    if (!config.ok) return;
    expect(config.url).toBe("http://localhost:3000");
    expect(config.options.secret).toBe(env.AUTH_SECRET);
    expect(config.options.providers.map((p) => p.id)).toEqual(["google"]);
  });

  it("F-08 AC-005 the auth route answers 503 with a JSON code and logs the variable's name only", async () => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    vi.stubEnv("AUTH_GOOGLE_SECRET", "");
    const lines = captureLog();
    const request = new Request(
      "https://wildcaninestudios.com/api/auth/signin",
    ) as NextRequest;
    const context = { params: Promise.resolve({ nextauth: ["signin"] }) };
    for (const handler of [route.GET, route.POST]) {
      const response = await handler(request, context);
      expect(response.status).toBe(503);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toEqual({ error: "not_configured" });
    }
    expect(lines).toContain(
      "admin sign-in not configured: AUTH_GOOGLE_SECRET missing",
    );
    expectNoSecret(lines);
  });

  it("F-08 AC-002 the signIn callback accepts a verified allowed email", async () => {
    const lines = captureLog();
    expect(
      await signIn({ email: " owner@example.COM ", email_verified: true }),
    ).toBe(true);
    expect(lines).toEqual([]);
  });

  it.each([
    ["not_allowed", { email: "other@example.com", email_verified: true }],
    [
      "email_not_verified",
      { email: "owner@example.com", email_verified: false },
    ],
    ["email_not_verified", { email: "owner@example.com" }],
    ["email_missing", { email_verified: true }],
  ])(
    "F-08 AC-002 AC-003 AC-006 refuses (%s) to the sign-in page, logging the code only",
    async (reason, profile) => {
      const lines = captureLog();
      expect(await signIn(profile)).toBe(`${ADMIN_SIGN_IN_PATH}?error=refused`);
      expect(lines).toEqual([`admin sign-in refused: ${reason}`]);
      expectNoSecret(lines, ["other@example.com", "owner@example.com"]);
    },
  );

  it("F-08 AC-003 sends the sign-in and error pages to the admin sign-in page", () => {
    expect(options().pages).toEqual({
      signIn: "/admin/sign-in",
      error: "/admin/sign-in",
    });
  });

  it.each([
    [undefined, null],
    [null, null],
    ["", null],
    ["refused", "refused"],
    ["AccessDenied", "refused"],
    ["OAuthCallback", "failed"],
    ["OAuthSignin", "failed"],
    ["Configuration", "failed"],
    ["anything", "failed"],
  ] as const)(
    "F-08 AC-003 the sign-in page shows error %s as %s",
    (error, code) => {
      expect(signInErrorCode(error)).toBe(code);
    },
  );

  it("F-08 AC-006 the logger writes Auth.js's code only, never its metadata", () => {
    const lines = captureLog();
    const logger = options().logger;
    const metadata = {
      error: new Error(`token ${env.AUTH_SECRET} for owner@example.com`),
      profile: { email: "owner@example.com" },
    };
    logger?.error?.("OAUTH_CALLBACK_ERROR", metadata);
    logger?.error?.("owner@example.com", metadata);
    logger?.warn?.("NEXTAUTH_URL");
    logger?.debug?.("OAUTH_CALLBACK_RESPONSE", { token: env.AUTH_SECRET });
    expect(lines).toEqual([
      "admin auth error: OAUTH_CALLBACK_ERROR",
      "admin auth error: UNKNOWN",
      "admin auth warning: NEXTAUTH_URL",
    ]);
    expectNoSecret(lines, ["owner@example.com"]);
  });

  it.each([
    ["https://wildcaninestudios.com", true, "__Secure-next-auth.session-token"],
    ["http://localhost:3000", false, "next-auth.session-token"],
  ])(
    "F-08 AC-011 the session cookie on %s is HttpOnly, SameSite=Lax, Secure %s",
    (url, secure, name) => {
      const config = options({ AUTH_URL: url });
      expect(config.useSecureCookies).toBe(secure);
      expect(config.cookies?.sessionToken).toEqual({
        name,
        options: { httpOnly: true, sameSite: "lax", path: "/", secure },
      });
    },
  );

  it("F-08 AC-014 a JWT session lasts 30 days, with updateAge of a day", () => {
    expect(options().session).toEqual({
      strategy: "jwt",
      maxAge: 30 * 24 * 60 * 60,
      updateAge: 24 * 60 * 60,
    });
  });
});

describe("F-08 AC-014 session life with a fixed clock", () => {
  const start = new Date("2026-12-01T12:00:00.000Z");
  const day = 24 * 60 * 60 * 1000;
  const cookieName = "__Secure-next-auth.session-token";

  /** Reads the session as an admin request does, keeping its Set-Cookie lines. */
  async function readSession(config: AuthOptions, token: string) {
    let setCookies: string[] = [];
    vi.stubEnv("NEXTAUTH_URL", env.AUTH_URL);
    const req = {
      headers: { host: "wildcaninestudios.com" },
      cookies: { [cookieName]: token },
    };
    const res = {
      getHeader: () => setCookies,
      setHeader: (_name: string, value: string[]) => {
        setCookies = value;
      },
    };
    const session: unknown = await getServerSession(
      // A fake of Node's request and response: getServerSession reads the
      // headers and cookies and writes the Set-Cookie lines only.
      req as unknown as IncomingMessage & { cookies: Record<string, string> },
      res as unknown as ServerResponse,
      config,
    );
    return { session, setCookies };
  }

  async function tokenAt(config: AuthOptions, at: Date) {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(at);
    return encode({
      token: { email: env.ADMIN_EMAIL, sub: "1" },
      secret: env.AUTH_SECRET,
      maxAge: config.session?.maxAge,
    });
  }

  it("F-08 AC-014 a visit after two days restarts the 30 days", async () => {
    const config = options();
    const token = await tokenAt(config, start);
    vi.setSystemTime(new Date(start.getTime() + 2 * day));
    const { session, setCookies } = await readSession(config, token);
    expect(session).toMatchObject({ user: { email: env.ADMIN_EMAIL } });
    const renewed = new Date(start.getTime() + 32 * day).toUTCString();
    const sessionCookie = setCookies.filter((line) =>
      line.startsWith(`${cookieName}=`),
    );
    expect(sessionCookie).toHaveLength(1);
    expect(sessionCookie[0]).toContain(`Expires=${renewed}`);
    expect(sessionCookie[0]).toMatch(/HttpOnly/);
    expect(sessionCookie[0]).toMatch(/Secure/);
    expect(sessionCookie[0]).toMatch(/SameSite=Lax/);
  });

  it("F-08 AC-014 a visit within the first day also restarts the 30 days (JWT sessions)", async () => {
    const config = options();
    const token = await tokenAt(config, start);
    vi.setSystemTime(new Date(start.getTime() + 60 * 60 * 1000));
    const { session, setCookies } = await readSession(config, token);
    expect(session).toMatchObject({ user: { email: env.ADMIN_EMAIL } });
    const renewed = new Date(
      start.getTime() + 30 * day + 60 * 60 * 1000,
    ).toUTCString();
    expect(
      setCookies.filter((line) => line.startsWith(`${cookieName}=`)),
    ).toEqual([expect.stringContaining(`Expires=${renewed}`)]);
  });

  it("F-08 AC-014 a session last renewed 29 days ago still counts", async () => {
    const config = options();
    const token = await tokenAt(config, start);
    vi.setSystemTime(new Date(start.getTime() + 29 * day));
    const { session } = await readSession(config, token);
    expect(session).toMatchObject({ user: { email: env.ADMIN_EMAIL } });
  });

  it("F-08 AC-014 AC-006 a session older than 30 days is no session, logged by code only", async () => {
    const config = options();
    const token = await tokenAt(config, start);
    vi.setSystemTime(new Date(start.getTime() + 30 * day + 60 * 1000));
    const lines = captureLog();
    const { session, setCookies } = await readSession(config, token);
    expect(session).toBeNull();
    expect(setCookies.join("\n")).toContain(`${cookieName}=;`);
    expect(lines).toEqual(["admin auth error: JWT_SESSION_ERROR"]);
    expectNoSecret(lines, [token]);
  });
});
