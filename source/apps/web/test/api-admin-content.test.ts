// @vitest-environment node
import {
  createMemoryRepositories,
  pageTag,
  seedContent,
  STUDIO_TAG,
  type Repositories,
} from "@wcs/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth/next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as pagesRoute from "../app/api/admin/content/pages/[id]/route";
import * as studioRoute from "../app/api/admin/content/studio/route";
import { MAX_BODY_BYTES } from "../app/api/admin/admin-endpoint";
import { setContentRepositories } from "../site/content";

// The admin routes of the studio settings and the page texts (F-08 AC-027,
// AC-032, AC-042, AC-043), over the seeded in-memory repositories, a faked
// session and a fixed clock.

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));

const origin = "https://wildcaninestudios.com";
const seededAt = "2026-12-01T10:00:00.000Z";
const now = "2026-12-06T09:30:00.000Z";
let repositories: Repositories;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(now));
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("AUTH_SECRET", "secret-value-for-tests-only-0123456789");
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client-id-value");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-client-secret-value");
  vi.stubEnv("AUTH_URL", origin);
  vi.stubEnv("NEXTAUTH_URL", undefined);
  vi.mocked(getServerSession).mockResolvedValue({
    user: { email: "owner@example.com", name: "Pat" },
    expires: "2027-01-05T00:00:00.000Z",
  });
  vi.mocked(revalidateTag).mockClear();
  repositories = createMemoryRepositories();
  await seedContent(repositories, seededAt);
  setContentRepositories(repositories);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const noContext = {};
const page = (id: string) => ({ params: Promise.resolve({ id }) });

function request(method: string, body?: string, headers = {}): Request {
  return new Request(`${origin}/api/admin/content`, {
    method,
    headers: { origin, "content-type": "application/json", ...headers },
    ...(body === undefined ? {} : { body }),
  });
}

async function storedStudio() {
  const stored = await repositories.studioSettings.get();
  if (!stored.ok || stored.value === null) throw new Error("no settings");
  const document = stored.value;
  const { name, email, ownerFirstName, siteUrl } = document;
  const { phone, instagramHandle, serviceArea } = document;
  const input = { name, email, ownerFirstName, siteUrl };
  return { document, input: { ...input, phone, instagramHandle, serviceArea } };
}

describe("F-08 AC-042 the studio settings route", () => {
  it("F-08 AC-042 GET answers the stored settings, never cached", async () => {
    const { document } = await storedStudio();
    const response = await studioRoute.GET(request("GET"), noContext);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual(document);
  });

  it("F-08 AC-027 PUT saves with the current time and revalidates the studio tag", async () => {
    const { input } = await storedStudio();
    const changed = { ...input, ownerFirstName: "Alex" };
    const response = await studioRoute.PUT(
      request("PUT", JSON.stringify(changed)),
      noContext,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ownerFirstName: "Alex",
      updatedAt: now,
    });
    expect(vi.mocked(revalidateTag).mock.calls).toEqual([
      [STUDIO_TAG, { expire: 0 }],
    ]);
    const read = await studioRoute.GET(request("GET"), noContext);
    expect(await read.json()).toMatchObject({ ownerFirstName: "Alex" });
  });
});

describe("F-08 AC-043 the answers of the admin routes", () => {
  it.each([
    ["email", "not-an-email", "invalid_email"],
    ["streetAddress", "12 Elm Street", "unknown_field"],
  ])(
    "F-08 AC-043 a refused %s answers 400 with the code and path, never the value, and saves nothing",
    async (field, value, code) => {
      const { document, input } = await storedStudio();
      const response = await studioRoute.PUT(
        request("PUT", JSON.stringify({ ...input, [field]: value })),
        noContext,
      );
      expect(response.status).toBe(400);
      const text = await response.text();
      expect(JSON.parse(text)).toEqual({ error: code, path: [field] });
      expect(text).not.toContain(value);
      expect((await storedStudio()).document).toEqual(document);
      expect(revalidateTag).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["not JSON", "{ownerFirstName:", 400, "invalid_json"],
    ["an array", "[]", 400, "invalid_input"],
    ["null", "null", 400, "invalid_input"],
    ["empty", "", 400, "invalid_json"],
    [
      "over 256 KB",
      JSON.stringify({ x: "a".repeat(MAX_BODY_BYTES) }),
      413,
      "too_large",
    ],
  ])(
    "F-08 AC-043 a body that is %s answers %i and changes nothing",
    async (_name, body, status, code) => {
      const { document } = await storedStudio();
      const response = await studioRoute.PUT(request("PUT", body), noContext);
      expect(response.status).toBe(status);
      expect(await response.json()).toEqual({ error: code });
      expect((await storedStudio()).document).toEqual(document);
    },
  );

  it("F-08 AC-043 a declared length over 256 KB answers 413 without reading", async () => {
    const response = await studioRoute.PUT(
      request("PUT", "{}", { "content-length": String(MAX_BODY_BYTES + 1) }),
      noContext,
    );
    expect(response.status).toBe(413);
  });

  it.each(["unavailable", "invalid_document"] as const)(
    "F-08 AC-043 %s answers 503 with the code and no detail",
    async (code) => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      vi.spyOn(repositories.studioSettings, "get").mockResolvedValue({
        ok: false,
        error: { code, documentType: "studioSettings" },
      });
      const response = await studioRoute.GET(request("GET"), noContext);
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: code });
    },
  );

  it("F-08 AC-043 a failed write answers 503 unavailable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(repositories.studioSettings, "put").mockRejectedValue(
      new Error("down"),
    );
    const { input } = await storedStudio();
    const response = await studioRoute.PUT(
      request("PUT", JSON.stringify(input)),
      noContext,
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it.each(["POST", "PATCH", "DELETE", "OPTIONS"] as const)(
    "F-08 AC-043 %s answers 405 on both routes",
    async (method) => {
      const studio = await studioRoute[method](request(method), noContext);
      const text = await pagesRoute[method](request(method), page("home"));
      for (const response of [studio, text]) {
        expect(response.status).toBe(405);
        expect(response.headers.get("Allow")).toBe("GET, PUT");
      }
    },
  );
});

describe("F-08 AC-032 the page text route", () => {
  it("F-08 AC-042 GET answers a page text in both languages", async () => {
    const response = await pagesRoute.GET(request("GET"), page("about"));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      id: "about",
      body: { en: expect.any(String), es: expect.any(String) },
    });
  });

  it("F-08 AC-032 PUT saves the texts and revalidates that page's tag", async () => {
    const body = { en: "# Hello", es: "# Hola" };
    const response = await pagesRoute.PUT(
      request("PUT", JSON.stringify({ body })),
      page("faq"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ body, updatedAt: now });
    expect(vi.mocked(revalidateTag).mock.calls).toEqual([
      [pageTag("faq"), { expire: 0 }],
    ]);
  });

  it("F-08 AC-032 an empty text is refused under its language and nothing is saved", async () => {
    const before = await repositories.pageTexts.get("faq");
    const response = await pagesRoute.PUT(
      request("PUT", JSON.stringify({ body: { en: "  ", es: "# Hola" } })),
      page("faq"),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "required",
      path: ["body", "en"],
    });
    expect(await repositories.pageTexts.get("faq")).toEqual(before);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it.each(["GET", "PUT"] as const)(
    "F-08 AC-043 %s of an unknown page answers 404",
    async (method) => {
      const response = await pagesRoute[method](
        request(method, method === "PUT" ? "{}" : undefined),
        page("pricing"),
      );
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: "not_found" });
    },
  );
});
