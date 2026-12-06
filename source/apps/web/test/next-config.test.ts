// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
// The experimental helper runs Next's own redirect matcher (host regex, path and
// query), which a check of the config object alone cannot prove; the lock file
// pins the Next version, and an API change fails this test loudly.
import {
  getRedirectUrl,
  getRewrittenUrl,
  unstable_getResponseFromNextConfig,
} from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";

const workspaceRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../..",
);

async function request(url: string) {
  return unstable_getResponseFromNextConfig({
    url,
    nextConfig,
    headers: { host: new URL(url).host },
  });
}

describe("@wcs/web Next.js configuration", () => {
  it("F-03 AC-007 traces files from the workspace root (source/)", () => {
    expect(nextConfig.outputFileTracingRoot).toBe(workspaceRoot);
    const manifest: unknown = JSON.parse(
      readFileSync(join(workspaceRoot, "package.json"), "utf8"),
    );
    expect(manifest).toMatchObject({
      workspaces: expect.arrayContaining([
        "apps/web",
        "packages/core",
        "packages/server",
      ]) as unknown,
    });
  });

  it("F-05 AC-022 serves app/global-not-found.tsx for addresses that match no route", () => {
    expect(nextConfig.experimental?.globalNotFound).toBe(true);
  });

  it.each([
    ["https://www.wildcaninestudios.com/", "https://wildcaninestudios.com/"],
    [
      "https://www.wildcaninestudios.com/portfolio",
      "https://wildcaninestudios.com/portfolio",
    ],
    [
      "https://www.wildcaninestudios.com/es/gallery/abc?view=grid&page=2",
      "https://wildcaninestudios.com/es/gallery/abc?view=grid&page=2",
    ],
    [
      "http://www.wildcaninestudios.com/book?pet=dog",
      "https://wildcaninestudios.com/book?pet=dog",
    ],
  ])(
    "F-03 AC-018 permanently redirects %s to the apex keeping path and query",
    async (from, to) => {
      const response = await request(from);
      expect(response.status).toBe(308);
      expect(getRedirectUrl(response)).toBe(to);
    },
  );

  it.each([
    "https://wildcaninestudios.com/",
    "https://wildcaninestudios.com/portfolio?page=2",
    "https://wildcaninestudios.com/api/health",
  ])("F-03 AC-018 does not redirect the apex domain: %s", async (url) => {
    const response = await request(url);
    expect(response.status).toBe(200);
    expect(getRedirectUrl(response)).toBeNull();
  });

  it.each([
    "https://wwwxwildcaninestudios.com/",
    "https://www.wildcaninestudios.com.example.org/",
  ])("F-03 AC-018 does not redirect a look-alike host: %s", async (url) => {
    const response = await request(url);
    expect(response.status).toBe(200);
    expect(getRedirectUrl(response)).toBeNull();
  });

  it.each([
    "/admin",
    "/admin/sign-in",
    "/admin/portfolio",
    "/admin/content/policies/privacy",
  ])(
    "F-08 AC-013 %s is left to the admin routes, not sent to the 404 page",
    async (path) => {
      const response = await request(`https://wildcaninestudios.com${path}`);
      expect(getRewrittenUrl(response)).toBeNull();
    },
  );

  it.each(["/administrator", "/admins/sign-in"])(
    "F-05 AC-022 %s, only looking like the admin area, is sent to the 404 page",
    async (path) => {
      const response = await request(`https://wildcaninestudios.com${path}`);
      const target = getRewrittenUrl(response);
      expect(target === null ? null : new URL(target).pathname).toBe(
        "/en/missing",
      );
    },
  );
});
