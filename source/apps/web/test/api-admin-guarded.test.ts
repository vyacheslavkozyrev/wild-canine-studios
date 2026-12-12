// @vitest-environment node
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  createMemoryRepositories,
  seedContent,
  type Repositories,
} from "@wcs/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth/next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setContentRepositories } from "../site/content";

// Every route under `app/api/admin/` answers each of its methods with 401
// `unauthenticated` when there is no admin session, and changes nothing
// (F-08 AC-009). The route files are found on disk, so a route a later
// feature adds is checked without changing this test.

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));

const origin = "https://wildcaninestudios.com";
const seededAt = "2026-12-01T10:00:00.000Z";
let repositories: Repositories;

beforeEach(async () => {
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("AUTH_SECRET", "secret-value-for-tests-only-0123456789");
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client-id-value");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-client-secret-value");
  vi.stubEnv("AUTH_URL", origin);
  vi.stubEnv("NEXTAUTH_URL", undefined);
  vi.mocked(getServerSession).mockResolvedValue(null);
  vi.mocked(revalidateTag).mockClear();
  repositories = createMemoryRepositories();
  await seedContent(repositories, seededAt);
  setContentRepositories(repositories);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const apiRoot = "app/api/admin";

/** The value each dynamic segment is called with. */
const segmentValues: Readonly<Record<string, string>> = {
  id: "home",
  version: "v0.1",
  size: "web",
  key: "booking-received",
  releaseId: "rel-1.pdf",
  photoId: "photo-1",
};

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const;

type Handler = (request: Request, context: unknown) => Promise<Response>;

const routeFiles = readdirSync(apiRoot, {
  recursive: true,
  encoding: "utf8",
}).filter((file) => /(^|[\\/])route\.ts$/.test(file));

function paramsOf(file: string): Record<string, string> {
  const params: Record<string, string> = {};
  for (const folder of file.split(/[\\/]/).slice(0, -1)) {
    const name = /^\[(.+)\]$/.exec(folder)?.[1];
    if (name === undefined) continue;
    const value = segmentValues[name];
    if (value === undefined) throw new Error(`add a value for ${file}`);
    params[name] = value;
  }
  return params;
}

async function snapshot() {
  return [
    await repositories.studioSettings.get(),
    await repositories.pageTexts.list(),
    await repositories.policyVersions.list("terms"),
    await repositories.services.list(),
    await repositories.pricingSettings.get(),
    await repositories.holidayDates.list(),
  ];
}

describe("F-08 AC-009 every admin route is guarded", () => {
  it("F-08 AC-009 finds the studio settings, page text and policy routes", () => {
    expect(routeFiles.map((file) => file.replaceAll("\\", "/"))).toEqual(
      expect.arrayContaining([
        "content/studio/route.ts",
        "content/pages/[id]/route.ts",
        "content/policies/[id]/route.ts",
        "content/policies/[id]/[version]/route.ts",
        "content/policies/[id]/[version]/publish/route.ts",
      ]),
    );
  });

  it("F-11 AC-023 finds the service, order and pricing routes", () => {
    expect(routeFiles.map((file) => file.replaceAll("\\", "/"))).toEqual(
      expect.arrayContaining([
        "services/route.ts",
        "services/[id]/route.ts",
        "services/order/route.ts",
        "pricing/route.ts",
      ]),
    );
  });

  it("F-12 AC-026 finds the holiday date routes", () => {
    expect(routeFiles.map((file) => file.replaceAll("\\", "/"))).toEqual(
      expect.arrayContaining([
        "holidays/route.ts",
        "holidays/[id]/route.ts",
        "holidays/[id]/slots/route.ts",
      ]),
    );
  });

  it("F-31 AC-007 finds the portfolio filter routes", () => {
    expect(routeFiles.map((file) => file.replaceAll("\\", "/"))).toEqual(
      expect.arrayContaining([
        "portfolio/filters/route.ts",
        "portfolio/filters/order/route.ts",
      ]),
    );
  });

  it.each(routeFiles)(
    "F-08 AC-009 %s answers 401 to every method without a session and changes nothing",
    async (file) => {
      const url = pathToFileURL(join(process.cwd(), apiRoot, file));
      const route = (await import(/* @vite-ignore */ url.href)) as Partial<
        Record<(typeof METHODS)[number], Handler>
      >;
      const methods = METHODS.filter((method) => route[method] !== undefined);
      expect(methods).not.toEqual([]);
      const before = await snapshot();
      for (const method of methods) {
        const handler = route[method] as Handler;
        const request = new Request(`${origin}/api/admin/${file}`, {
          method,
          headers: { origin, "content-type": "application/json" },
          ...(method === "GET" || method === "OPTIONS"
            ? {}
            : { body: JSON.stringify({ body: { en: "x", es: "y" } }) }),
        });
        const context = { params: Promise.resolve(paramsOf(file)) };
        const response = await handler(request, context);
        expect(response.status, method).toBe(401);
        expect(await response.json()).toEqual({ error: "unauthenticated" });
        expect(response.headers.get("Cache-Control")).toBe("no-store");
      }
      expect(await snapshot()).toEqual(before);
      expect(revalidateTag).not.toHaveBeenCalled();
    },
  );
});
