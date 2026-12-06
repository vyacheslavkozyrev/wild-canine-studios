// @vitest-environment node
import {
  createMemoryRepositories,
  policyTag,
  seedContent,
  type Repositories,
} from "@wcs/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth/next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as versionsRoute from "../app/api/admin/content/policies/[id]/route";
import * as draftRoute from "../app/api/admin/content/policies/[id]/[version]/route";
import * as publishRoute from "../app/api/admin/content/policies/[id]/[version]/publish/route";
import { setContentRepositories } from "../site/content";

// The admin routes of the policy versions (F-08 AC-034, AC-036, AC-037,
// AC-038, AC-042, AC-043), over the seeded in-memory repositories (each
// policy published as v0.1), a faked session and a fixed clock.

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

const params = (id: string, version?: string) => ({
  params: Promise.resolve(version === undefined ? { id } : { id, version }),
});

function request(method: string, body?: unknown): Request {
  return new Request(`${origin}/api/admin/content/policies`, {
    method,
    headers: { origin, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const texts = {
  legalReview: "pending",
  title: { en: "Site terms", es: "Términos del sitio" },
  body: { en: "# Terms", es: "# Términos" },
};

async function stored() {
  const versions = await repositories.policyVersions.list("terms");
  if (!versions.ok) throw new Error("no versions");
  return versions.value;
}

async function createDraft(version = "v0.2") {
  return versionsRoute.POST(
    request("POST", { ...texts, version }),
    params("terms"),
  );
}

describe("F-08 AC-042 the policy versions route", () => {
  it("F-08 AC-042 GET answers every version newest first, drafts included", async () => {
    await createDraft();
    const response = await versionsRoute.GET(request("GET"), params("terms"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const versions = (await response.json()) as { version: string }[];
    expect(versions.map(({ version }) => version)).toEqual(["v0.2", "v0.1"]);
  });

  it("F-08 AC-034 POST creates the draft with the current time and revalidates nothing", async () => {
    const response = await createDraft();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ...texts,
      id: "terms-v0.2",
      policyId: "terms",
      version: "v0.2",
      status: "draft",
      updatedAt: now,
    });
    expect((await stored()).map(({ status }) => status)).toEqual([
      "published",
      "draft",
    ]);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("F-08 AC-042 POST takes the policy from the path, never the body", async () => {
    const response = await versionsRoute.POST(
      request("POST", { ...texts, version: "v0.2", policyId: "privacy" }),
      params("terms"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ policyId: "terms" });
  });

  it.each([
    ["v0.1", 409, "version_not_greater"],
    ["v0.0.9", 409, "version_not_greater"],
    ["0.2", 400, "invalid_version"],
    ["v0.2-beta", 400, "invalid_version"],
  ])(
    "F-08 AC-034 version %s answers %i %s and creates nothing",
    async (version, status, code) => {
      const before = await stored();
      const response = await createDraft(version);
      expect(response.status).toBe(status);
      expect(await response.json()).toEqual({ error: code, path: ["version"] });
      expect(await stored()).toEqual(before);
    },
  );

  it("F-08 AC-038 a second draft answers 409 draft_exists", async () => {
    await createDraft();
    const response = await createDraft("v0.3");
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "draft_exists" });
  });
});

describe("F-08 AC-036 the draft route", () => {
  it("F-08 AC-042 PUT saves the draft's texts with the current time", async () => {
    await createDraft();
    const changed = { ...texts, body: { en: "# New", es: "# Nuevo" } };
    const response = await draftRoute.PUT(
      request("PUT", changed),
      params("terms", "v0.2"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      version: "v0.2",
      body: changed.body,
      updatedAt: now,
    });
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("F-08 AC-042 PUT takes the version from the path, never the body", async () => {
    await createDraft();
    const response = await draftRoute.PUT(
      request("PUT", { ...texts, version: "v0.1" }),
      params("terms", "v0.2"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      version: "v0.2",
      status: "draft",
    });
  });

  it("F-08 AC-043 PUT refuses an empty text with its path and saves nothing", async () => {
    await createDraft();
    const before = await stored();
    const response = await draftRoute.PUT(
      request("PUT", { ...texts, title: { en: " ", es: "Términos" } }),
      params("terms", "v0.2"),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "required",
      path: ["title", "en"],
    });
    expect(await stored()).toEqual(before);
  });

  it("F-08 AC-036 DELETE discards the draft and revalidates nothing", async () => {
    await createDraft();
    const response = await draftRoute.DELETE(
      request("DELETE"),
      params("terms", "v0.2"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ version: "v0.2" });
    expect((await stored()).map(({ version }) => version)).toEqual(["v0.1"]);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it.each(["PUT", "DELETE"] as const)(
    "F-08 AC-038 %s of a published version answers 409 not_a_draft and changes nothing",
    async (method) => {
      const before = await stored();
      const response = await draftRoute[method](
        request(method, method === "PUT" ? texts : undefined),
        params("terms", "v0.1"),
      );
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({ error: "not_a_draft" });
      expect(await stored()).toEqual(before);
      expect(revalidateTag).not.toHaveBeenCalled();
    },
  );
});

describe("F-08 AC-037 the publish route", () => {
  it.each(["pending", "reviewed"] as const)(
    "F-08 AC-037 publishes with legal review %s, retires v0.1 and revalidates the policy",
    async (legalReview) => {
      await createDraft();
      const response = await publishRoute.POST(
        request("POST", { legalReview }),
        params("terms", "v0.2"),
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        published: { version: "v0.2", legalReview, publishedAt: now },
        retired: { version: "v0.1", status: "retired" },
      });
      expect(vi.mocked(revalidateTag).mock.calls).toEqual([
        [policyTag("terms"), { expire: 0 }],
      ]);
    },
  );

  it("F-08 AC-043 a legal review outside the two choices answers 400 and publishes nothing", async () => {
    await createDraft();
    const before = await stored();
    const response = await publishRoute.POST(
      request("POST", { legalReview: "approved" }),
      params("terms", "v0.2"),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "invalid_legal_review",
      path: ["legalReview"],
    });
    expect(await stored()).toEqual(before);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("F-08 AC-038 publishing a published version answers 409 not_a_draft", async () => {
    const response = await publishRoute.POST(
      request("POST", { legalReview: "reviewed" }),
      params("terms", "v0.1"),
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "not_a_draft" });
  });
});

describe("F-08 AC-043 the answers of the policy routes", () => {
  it.each([
    [
      "GET versions of an unknown policy",
      () => versionsRoute.GET(request("GET"), params("cookies")),
    ],
    [
      "POST a draft of an unknown policy",
      () => versionsRoute.POST(request("POST", texts), params("cookies")),
    ],
    [
      "PUT a version that does not exist",
      () => draftRoute.PUT(request("PUT", texts), params("terms", "v9")),
    ],
    [
      "DELETE a segment that is not a version",
      () => draftRoute.DELETE(request("DELETE"), params("terms", "latest")),
    ],
    [
      "publish a draft of an unknown policy",
      () =>
        publishRoute.POST(request("POST", texts), params("cookies", "v0.2")),
    ],
    [
      "publish a version that does not exist",
      () =>
        publishRoute.POST(
          request("POST", { legalReview: "pending" }),
          params("terms", "v0.2"),
        ),
    ],
  ])("F-08 AC-043 %s answers 404", async (_name, call) => {
    const response = await call();
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "not_found" });
  });

  it("F-08 AC-043 a body that is not JSON answers 400 and creates nothing", async () => {
    const before = await stored();
    const response = await versionsRoute.POST(
      new Request(`${origin}/api/admin/content/policies/terms`, {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: "{version:",
      }),
      params("terms"),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_json" });
    expect(await stored()).toEqual(before);
  });

  it("F-08 AC-043 a failed write answers 503 unavailable and logs the code alone", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(repositories.policyVersions, "createDraft").mockRejectedValue(
      new Error("down"),
    );
    const response = await createDraft();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
    expect(log.mock.calls).toEqual([
      ["admin content error: policyVersion unavailable"],
    ]);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it.each([
    [versionsRoute, ["PUT", "PATCH", "DELETE", "OPTIONS"], "GET, POST"],
    [draftRoute, ["GET", "POST", "PATCH", "OPTIONS"], "PUT, DELETE"],
    [publishRoute, ["GET", "PUT", "PATCH", "DELETE", "OPTIONS"], "POST"],
  ] as const)(
    "F-08 AC-043 other methods answer 405 (allow %#)",
    async (route, methods, allow) => {
      for (const method of methods) {
        const handler = (route as Record<string, typeof draftRoute.PUT>)[
          method
        ];
        if (handler === undefined) throw new Error(`no ${method} handler`);
        const response = await handler(
          request(method),
          params("terms", "v0.1"),
        );
        expect(response.status, method).toBe(405);
        expect(response.headers.get("Allow")).toBe(allow);
      }
    },
  );
});
