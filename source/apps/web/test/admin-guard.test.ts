// @vitest-environment node
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AuthOptions, Session } from "next-auth";
import { encode } from "next-auth/jwt";
import { getServerSession } from "next-auth/next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  adminSession,
  requireAdminPage,
  safeReturnTo,
  withAdminRoute,
  type SessionReader,
} from "../auth/guard";

// A fixed clock for the JWT's issue and expiry times, and the guard's write
// of NEXTAUTH_URL undone after each test.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
  vi.stubEnv("NEXTAUTH_URL", undefined);
});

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
const origin = env.AUTH_URL;
const cookieName = "__Secure-next-auth.session-token";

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
  for (const value of [...Object.values(env), ...extra]) {
    expect(text).not.toContain(value.toLowerCase());
  }
}

/** A session reader over a real Auth.js JWT cookie (or none). */
async function cookieReader(email: string | null): Promise<SessionReader> {
  const cookies: Record<string, string> =
    email === null
      ? {}
      : {
          [cookieName]: await encode({
            token: { email, name: "Studio Owner", sub: "1" },
            secret: env.AUTH_SECRET,
          }),
        };
  return (options: AuthOptions) =>
    getServerSession(
      // A fake of Node's request and response: getServerSession reads the
      // headers and cookies and writes the Set-Cookie lines only.
      {
        headers: { host: "wildcaninestudios.com" },
        cookies,
      } as unknown as IncomingMessage & { cookies: Record<string, string> },
      {
        getHeader: () => [],
        setHeader: () => undefined,
      } as unknown as ServerResponse,
      options,
    );
}

const fixedReader =
  (session: Session | null): SessionReader =>
  () =>
    Promise.resolve(session);

/** The URL of the error `redirect()` throws. */
async function redirectTarget(run: Promise<unknown>): Promise<string> {
  const error: unknown = await run.then(
    () => null,
    (thrown: unknown) => thrown,
  );
  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String(error.digest)
      : "";
  expect(digest.startsWith("NEXT_REDIRECT;")).toBe(true);
  return digest.split(";")[2] ?? "";
}

describe("F-08 admin session", () => {
  it("F-08 AC-010 a session with the allowed email is the admin, ignoring case", async () => {
    const readSession = await cookieReader(" owner@example.COM ");
    expect(await adminSession({ env, readSession })).toEqual({
      status: "admin",
      name: "Studio Owner",
    });
  });

  it("F-08 AC-010 AC-006 a session whose email is no longer ADMIN_EMAIL is no session, logged by code", async () => {
    const lines = captureLog();
    const readSession = await cookieReader("owner@example.com");
    expect(
      await adminSession({
        env: { ...env, ADMIN_EMAIL: "new-owner@example.com" },
        readSession,
      }),
    ).toEqual({ status: "none" });
    expect(lines).toEqual(["admin session refused: not_allowed"]);
    expectNoSecret(lines, ["owner@example.com", "new-owner@example.com"]);
  });

  it.each([
    ["no cookie", null],
    ["a session without an email", { expires: "" }],
  ])("F-08 AC-010 %s is no session", async (_case, session) => {
    captureLog();
    const readSession =
      session === null ? await cookieReader(null) : fixedReader(session);
    expect(await adminSession({ env, readSession })).toEqual({
      status: "none",
    });
  });

  it("F-08 AC-006 an unreadable session is no session, logged without its error", async () => {
    const lines = captureLog();
    const readSession: SessionReader = () =>
      Promise.reject(
        new Error(`bad token ${env.AUTH_SECRET} owner@example.com`),
      );
    expect(await adminSession({ env, readSession })).toEqual({
      status: "none",
    });
    expect(lines).toEqual(["admin session error: unreadable"]);
    expectNoSecret(lines, ["owner@example.com"]);
  });

  it("F-08 AC-005 is not configured without a sign-in variable, naming it only", async () => {
    const lines = captureLog();
    const readSession = vi.fn(fixedReader(null));
    expect(
      await adminSession({ env: { ...env, AUTH_SECRET: "" }, readSession }),
    ).toEqual({ status: "not_configured", variable: "AUTH_SECRET" });
    expect(readSession).not.toHaveBeenCalled();
    expect(lines).toEqual([
      "admin sign-in not configured: AUTH_SECRET missing",
    ]);
  });

  it("F-08 AC-010 sets NEXTAUTH_URL from AUTH_URL before reading the session", async () => {
    let seen: string | undefined;
    const readSession: SessionReader = () => {
      seen = process.env.NEXTAUTH_URL;
      return Promise.resolve(null);
    };
    await adminSession({ env, readSession });
    expect(seen).toBe(origin);
  });
});

describe("F-08 AC-004 safe return-to path", () => {
  it.each([
    ["/admin", "/admin"],
    ["/admin/content", "/admin/content"],
    [
      "/admin/content/pages/about?tab=preview#es",
      "/admin/content/pages/about?tab=preview#es",
    ],
  ])("F-08 AC-004 keeps %s", (value, expected) => {
    expect(safeReturnTo(value)).toBe(expected);
  });

  it.each([
    undefined,
    null,
    42,
    ["/admin/content"],
    "",
    "admin/content",
    "/",
    "/en",
    "/services",
    "/administrator",
    "/admin/../services",
    "/admin/%2e%2e/services",
    "/admin/sign-in",
    "/admin/sign-in/",
    "/admin/sign-in?returnTo=/admin",
    "//evil.example/admin",
    "/\\evil.example/admin",
    "/\t/evil.example/admin",
    "https://evil.example/admin",
    "javascript:alert(1)",
    "/api/admin/content/studio",
  ])("F-08 AC-004 uses the dashboard for %j", (value) => {
    expect(safeReturnTo(value)).toBe("/admin");
  });
});

describe("F-08 admin page guard", () => {
  it("F-08 AC-008 AC-004 sends a visitor with no session to sign in, keeping the path", async () => {
    const readSession = await cookieReader(null);
    expect(
      await redirectTarget(
        requireAdminPage("/admin/content/studio", { env, readSession }),
      ),
    ).toBe("/admin/sign-in?returnTo=%2Fadmin%2Fcontent%2Fstudio");
  });

  it("F-08 AC-010 sends a session of another email to sign in", async () => {
    captureLog();
    const readSession = await cookieReader("other@example.com");
    expect(
      await redirectTarget(requireAdminPage("/admin", { env, readSession })),
    ).toBe("/admin/sign-in?returnTo=%2Fadmin");
  });

  it("F-08 AC-004 never puts an unsafe path in returnTo", async () => {
    expect(
      await redirectTarget(
        requireAdminPage("//evil.example", {
          env,
          readSession: fixedReader(null),
        }),
      ),
    ).toBe("/admin/sign-in?returnTo=%2Fadmin");
  });

  it("F-08 AC-008 returns the admin session for the admin", async () => {
    const readSession = await cookieReader("owner@example.com");
    expect(await requireAdminPage("/admin", { env, readSession })).toEqual({
      status: "admin",
      name: "Studio Owner",
    });
  });

  it("F-08 AC-005 returns not_configured for the not-set-up page", async () => {
    captureLog();
    expect(
      await requireAdminPage("/admin", {
        env: { ...env, ADMIN_EMAIL: undefined },
        readSession: fixedReader(null),
      }),
    ).toEqual({ status: "not_configured", variable: "ADMIN_EMAIL" });
  });
});

describe("F-08 admin route guard", () => {
  const context = { params: Promise.resolve({}) };

  function guarded(readSession: SessionReader, routeEnv: typeof env = env) {
    const handler = vi.fn(() => Promise.resolve(Response.json({ ok: true })));
    return {
      handler,
      route: withAdminRoute(handler, { env: routeEnv, readSession }),
    };
  }

  function request(method: string, requestOrigin?: string) {
    return new Request(`${origin}/api/admin/content/studio`, {
      method,
      headers: requestOrigin === undefined ? {} : { Origin: requestOrigin },
    });
  }

  async function expectAnswer(
    response: Response,
    status: number,
    body: unknown,
  ) {
    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual(body);
  }

  it.each(["GET", "POST", "PUT", "DELETE"])(
    "F-08 AC-009 AC-012 %s without a session answers 401 unauthenticated and runs nothing",
    async (method) => {
      const { handler, route } = guarded(await cookieReader(null));
      await expectAnswer(await route(request(method, origin), context), 401, {
        error: "unauthenticated",
      });
      expect(handler).not.toHaveBeenCalled();
    },
  );

  it("F-08 AC-010 a session of another email answers 401", async () => {
    captureLog();
    const { handler, route } = guarded(await cookieReader("other@example.com"));
    await expectAnswer(await route(request("PUT", origin), context), 401, {
      error: "unauthenticated",
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it.each([
    ["POST", undefined],
    ["PUT", "https://evil.example"],
    ["DELETE", "http://wildcaninestudios.com"],
    ["PATCH", "null"],
  ])(
    "F-08 AC-011 AC-006 %s with Origin %s answers 403 forbidden_origin, even for the admin",
    async (method, requestOrigin) => {
      const lines = captureLog();
      const { handler, route } = guarded(
        await cookieReader("owner@example.com"),
      );
      await expectAnswer(
        await route(request(method, requestOrigin), context),
        403,
        { error: "forbidden_origin" },
      );
      expect(handler).not.toHaveBeenCalled();
      expect(lines).toEqual(["admin route refused: forbidden_origin"]);
    },
  );

  it.each([
    ["GET", undefined],
    ["PUT", origin],
    ["POST", origin],
    ["DELETE", origin],
  ])(
    "F-08 AC-009 AC-012 the admin's %s runs the handler, answered no-store",
    async (method, requestOrigin) => {
      const { handler, route } = guarded(
        await cookieReader("owner@example.com"),
      );
      const req = request(method, requestOrigin);
      await expectAnswer(await route(req, context), 200, { ok: true });
      expect(handler).toHaveBeenCalledWith(req, context, {
        status: "admin",
        name: "Studio Owner",
      });
    },
  );

  it("F-08 AC-012 replaces a handler's own Cache-Control with no-store", async () => {
    const route = withAdminRoute(
      () =>
        Promise.resolve(
          new Response("x", {
            status: 201,
            headers: { "Cache-Control": "public, max-age=60" },
          }),
        ),
      { env, readSession: await cookieReader("owner@example.com") },
    );
    const response = await route(request("GET"), context);
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("F-08 AC-006 AC-012 a handler that throws answers 500 internal_error, logged by code only", async () => {
    const lines = captureLog();
    const route = withAdminRoute(
      () => Promise.reject(new Error("owner@example.com could not be saved")),
      { env, readSession: await cookieReader("owner@example.com") },
    );
    await expectAnswer(await route(request("GET"), context), 500, {
      error: "internal_error",
    });
    expect(lines).toEqual(["admin route error: internal_error"]);
    expectNoSecret(lines, ["owner@example.com"]);
  });

  it("F-08 AC-005 AC-006 answers 503 not_configured, logging the variable's name only", async () => {
    const lines = captureLog();
    const { handler, route } = guarded(
      await cookieReader("owner@example.com"),
      {
        ...env,
        AUTH_GOOGLE_ID: "",
      },
    );
    await expectAnswer(await route(request("GET"), context), 503, {
      error: "not_configured",
    });
    expect(handler).not.toHaveBeenCalled();
    expect(lines).toEqual([
      "admin sign-in not configured: AUTH_GOOGLE_ID missing",
    ]);
    expectNoSecret(lines);
  });
});
