// @vitest-environment node
import {
  getRewrittenUrl,
  unstable_getResponseFromNextConfig,
} from "next/experimental/testing/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as layout from "../app/[locale]/layout";
import * as about from "../app/[locale]/about/page";
import * as contact from "../app/[locale]/contact/page";
import * as faq from "../app/[locale]/faq/page";
import * as home from "../app/[locale]/page";
import * as policy from "../app/[locale]/policies/[policy]/page";
import * as services from "../app/[locale]/services/page";
import nextConfig from "../next.config";

// The public pages render on their first request and are cached (F-07
// AC-019): nothing is prerendered, so `next build` reads no database.

vi.mock("next-intl/server", async () => ({
  ...(await import("./intl-helpers")).intlServer,
}));

const pages = [
  ["home", home],
  ["services", services],
  ["about", about],
  ["faq", faq],
  ["contact", contact],
  ["policies/[policy]", policy],
] as const;

describe("F-07 AC-019 the pages render on demand", () => {
  afterEach(() => {
    vi.doUnmock("next/cache");
    vi.unstubAllEnvs();
  });

  it("F-07 AC-019 the locale layout and the policy page build no path ahead", () => {
    expect(layout.generateStaticParams()).toEqual([]);
    expect(policy.generateStaticParams()).toEqual([]);
  });

  it.each(pages)(
    "F-07 AC-019 the %s page sets no rendering mode of its own",
    (_page, module) => {
      expect(module).not.toHaveProperty("dynamic");
      expect(module).not.toHaveProperty("dynamicParams");
    },
  );

  it("F-07 AC-019 loading the content access reads no COSMOS_* variable; the first read does", async () => {
    vi.resetModules();
    vi.stubEnv("COSMOS_ENDPOINT", undefined);
    vi.stubEnv("COSMOS_DATABASE", undefined);
    vi.doMock("next/cache", () => ({
      unstable_cache: (read: () => Promise<unknown>) => read,
    }));
    const content = await import("../site/content");
    await expect(content.studioSettings()).rejects.toThrow(/COSMOS_ENDPOINT/);
  });
});

async function rewriteOf(path: string) {
  const response = await unstable_getResponseFromNextConfig({
    url: `https://wildcaninestudios.com${path}`,
    nextConfig,
  });
  const target = getRewrittenUrl(response);
  return target === null ? null : new URL(target).pathname;
}

describe("F-05 AC-022 addresses with no page reach no route, so the global 404 page answers", () => {
  it.each([
    ["/missing.png", "/en/missing"],
    ["/api", "/en/missing"],
    ["/api/about", "/en/missing"],
    ["/api/book", "/en/missing"],
    ["/fr/about", "/en/missing"],
    ["/es/policies/refunds", "/es/missing"],
    ["/en/policies/refunds", "/en/missing"],
  ])("F-05 AC-022 %s is sent to %s", async (path, target) => {
    expect(await rewriteOf(path)).toBe(target);
  });

  it.each([
    "/en/about",
    "/es",
    "/es/policies/release",
    "/en/policies/terms",
    "/api/health",
    "/api/services",
    "/api/portfolio/featured",
    "/api/studio",
    "/api/pages/faq",
    "/api/policies/release",
    "/api/policies/release/v0.1",
  ])("F-05 AC-022 %s is left to its route", async (path) => {
    expect(await rewriteOf(path)).toBeNull();
  });
});
