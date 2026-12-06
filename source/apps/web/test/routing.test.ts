// @vitest-environment node
import {
  getRedirectUrl,
  getRewrittenUrl,
  isRewrite,
  unstable_doesMiddlewareMatch,
} from "next/experimental/testing/server";
import { readdirSync } from "node:fs";
import { relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { ADMIN_PATH_HEADER } from "../auth/paths";
import nextConfig from "../next.config";
import { config, proxy } from "../proxy";

const site = "https://wildcaninestudios.com";

// The locale the proxy hands to the page (next-intl's request header override).
function servedLocale(response: Response) {
  return response.headers.get("x-middleware-request-x-next-intl-locale");
}

function request(path: string, acceptLanguage = "es-MX,es;q=0.9") {
  return new NextRequest(`${site}${path}`, {
    headers: { "accept-language": acceptLanguage },
  });
}

describe("F-05 language routing", () => {
  it.each([
    ["/", "/en"],
    ["/services", "/en/services"],
    ["/policies/privacy", "/en/policies/privacy"],
    ["/services?ref=card", "/en/services?ref=card"],
  ])(
    "F-05 AC-017 answers %s in English whatever Accept-Language says",
    async (path, internal) => {
      const response = await proxy(request(path));
      expect(getRedirectUrl(response)).toBeNull();
      expect(isRewrite(response)).toBe(true);
      expect(getRewrittenUrl(response)).toBe(`${site}${internal}`);
      expect(servedLocale(response)).toBe("en");
      expect(response.headers.get("set-cookie")).toBeNull();
    },
  );

  it.each(["/es", "/es/services", "/es/book?pet=dog"])(
    "F-05 AC-017 answers %s in Spanish whatever Accept-Language says",
    async (path) => {
      for (const acceptLanguage of ["es-MX,es;q=0.9", "en-US,en;q=0.9"]) {
        const response = await proxy(request(path, acceptLanguage));
        expect(getRedirectUrl(response)).toBeNull();
        expect(isRewrite(response)).toBe(false);
        expect(servedLocale(response)).toBe("es");
        expect(response.headers.get("set-cookie")).toBeNull();
      }
    },
  );

  it("F-05 AC-017 never redirects an English page to /es for a Spanish browser", async () => {
    const response = await proxy(request("/", "es"));
    expect(response.status).not.toBeGreaterThanOrEqual(300);
    expect(getRedirectUrl(response)).toBeNull();
  });

  it.each([
    ["/en", "/"],
    ["/en/", "/"],
    ["/en/services", "/services"],
    ["/en/policies/privacy", "/policies/privacy"],
    ["/en/services?ref=card&x=1", "/services?ref=card&x=1"],
  ])("F-05 AC-018 permanently redirects %s to %s", async (path, target) => {
    const response = await proxy(request(path));
    expect(response.status).toBe(308);
    expect(getRedirectUrl(response)).toBe(`${site}${target}`);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it.each(["/english", "/enroll", "/es/en"])(
    "F-05 AC-018 does not treat %s as the /en prefix",
    async (path) => {
      const response = await proxy(request(path));
      expect(response.status).not.toBe(308);
      expect(getRedirectUrl(response)).toBeNull();
    },
  );

  it.each([
    ["/", true],
    ["/services", true],
    ["/es/services", true],
    ["/en/services", true],
    ["/api/health", false],
    ["/api", false],
    ["/_next/static/chunks/main.js", false],
    ["/_next/image", false],
    ["/brand/logo.svg", false],
    ["/favicon.ico", false],
  ])(
    "F-05 AC-017 the proxy matcher on %s is %s (the F-03 health check stays at /api/health)",
    (url, matches) => {
      expect(unstable_doesMiddlewareMatch({ config, nextConfig, url })).toBe(
        matches,
      );
    },
  );
});

describe("F-08 the admin area outside the language routing", () => {
  it.each([
    "/admin",
    "/admin/sign-in",
    "/admin/sign-in?returnTo=%2Fadmin%2Fcontent",
    "/admin/portfolio",
    "/admin/content/policies/privacy/v0.2",
    "/admin/content?tab=pages&x=1",
  ])(
    "F-08 AC-013 AC-004 leaves %s alone (no language, no redirect) and hands its path and query to the frame",
    async (path) => {
      const response = await proxy(request(path));
      expect(response.status).toBeLessThan(300);
      expect(getRedirectUrl(response)).toBeNull();
      expect(isRewrite(response)).toBe(false);
      expect(servedLocale(response)).toBeNull();
      expect(response.headers.get("set-cookie")).toBeNull();
      expect(
        response.headers.get(`x-middleware-request-${ADMIN_PATH_HEADER}`),
      ).toBe(path);
    },
  );

  it("F-08 AC-004 replaces a path header the browser sent itself", async () => {
    const sent = new NextRequest(`${site}/admin/reviews`, {
      headers: { [ADMIN_PATH_HEADER]: "https://elsewhere.example" },
    });
    const response = await proxy(sent);
    expect(
      response.headers.get(`x-middleware-request-${ADMIN_PATH_HEADER}`),
    ).toBe("/admin/reviews");
  });

  it.each([
    "/admin",
    "/admin/",
    "/admin/sign-in",
    "/admin/content/policies/privacy/v0.2",
  ])("F-08 AC-004 the proxy runs on %s", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, nextConfig, url })).toBe(
      true,
    );
  });

  it.each(["/administrator", "/admins", "/es/admin", "/es/admin/content"])(
    "F-08 AC-013 %s is not the admin area: the language routing handles it",
    async (path) => {
      const response = await proxy(request(path));
      expect(
        response.headers.get(`x-middleware-request-${ADMIN_PATH_HEADER}`),
      ).toBeNull();
      expect(servedLocale(response)).not.toBeNull();
    },
  );

  it.each(["/es/admin", "/es/admin/content"])(
    "F-08 AC-013 does not send %s to the admin area",
    async (path) => {
      const response = await proxy(request(path));
      expect(response.status).toBeLessThan(300);
      expect(getRedirectUrl(response)).toBeNull();
      expect(isRewrite(response)).toBe(false);
      expect(servedLocale(response)).toBe("es");
    },
  );

  it("F-08 AC-013 /es/admin answers 404: no route under the locale segment can match admin", () => {
    const localeRoot = fileURLToPath(
      new URL("../app/[locale]", import.meta.url),
    );
    const folders = readdirSync(localeRoot, {
      recursive: true,
      withFileTypes: true,
    }).filter((entry) => entry.isDirectory());
    // A route group `(name)` adds no segment: an `admin` folder or a dynamic
    // folder whose parents are all groups would answer `/es/admin`.
    const underGroupsOnly = (parent: string) =>
      relative(localeRoot, parent)
        .split(sep)
        .every((segment) => segment === "" || /^\(.+\)$/.test(segment));
    const firstSegments = folders
      .filter((entry) => underGroupsOnly(entry.parentPath))
      .map((entry) => entry.name)
      .filter((name) => name === "admin" || name.startsWith("["));
    expect(firstSegments).toEqual([]);
  });
});
