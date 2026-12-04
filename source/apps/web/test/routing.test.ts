// @vitest-environment node
import {
  getRedirectUrl,
  getRewrittenUrl,
  isRewrite,
  unstable_doesMiddlewareMatch,
} from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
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
