// @vitest-environment node
import type { PolicyDraftInput } from "@wcs/core";
import type { Repositories } from "@wcs/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as page from "../app/api/pages/[id]/route";
import * as policy from "../app/api/policies/[id]/route";
import * as version from "../app/api/policies/[id]/[version]/route";
import * as studio from "../app/api/studio/route";
import { setContentRepositories } from "../site/content";
import { launchStudio, setLaunchContent } from "./content-helpers";

afterEach(async () => {
  vi.restoreAllMocks();
  await setLaunchContent();
});

const request = new Request("https://wildcaninestudios.com/api");
const context = <P>(params: P) => ({ params: Promise.resolve(params) });

const get = {
  studio: () => studio.GET(),
  page: (id: string) => page.GET(request, context({ id })),
  policy: (id: string) => policy.GET(request, context({ id })),
  version: (id: string, v: string) =>
    version.GET(request, context({ id, version: v })),
};

const at = "2026-12-05T12:00:00.000Z";
const draft: PolicyDraftInput = {
  policyId: "terms",
  version: "v0.2",
  legalReview: "reviewed",
  title: { en: "Terms, second", es: "Términos, segunda" },
  body: { en: "New terms.", es: "Términos nuevos." },
};

/** The launch content with a `v0.2` draft of the terms, published or not. */
async function withTermsDraft(publish: boolean): Promise<void> {
  const { policyVersions } = await setLaunchContent();
  expect((await policyVersions.createDraft(draft, at)).ok).toBe(true);
  if (publish) {
    expect(
      (await policyVersions.publish("terms", "v0.2", "reviewed", at)).ok,
    ).toBe(true);
  }
}

async function json(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

const FIELDS = ["body", "id", "legalReview", "publishedAt", "title", "version"];

describe("F-07 AC-021 GET /api/studio", () => {
  it("F-07 AC-021 answers 200 with exactly the studio settings fields", async () => {
    const omitted = { id: undefined, type: undefined, updatedAt: undefined };
    const body = await json(await get.studio());
    expect(body).toEqual({ ...launchStudio, ...omitted });
  });
});

describe("F-07 AC-021 GET /api/pages/<id>", () => {
  it("F-07 AC-021 answers a page text in both languages", async () => {
    const repositories = await setLaunchContent();
    const found = await repositories.pageTexts.get("faq");
    if (!found.ok || found.value === null) throw new Error("no faq text");
    const response = await get.page("faq");
    expect(response.status).toBe(200);
    expect(await json(response)).toEqual({ id: "faq", body: found.value.body });
  });

  it("F-07 AC-021 answers 404 for an unknown page without a read", async () => {
    const launch = await setLaunchContent();
    const read = vi.spyOn(launch.pageTexts, "get");
    const response = await get.page("missing");
    expect(response.status).toBe(404);
    expect(await json(response)).toEqual({ error: "not_found" });
    expect(read).not.toHaveBeenCalled();
  });

  it("F-07 AC-021 answers 404 for a page whose text is missing", async () => {
    const { pageTexts } = await setLaunchContent();
    vi.spyOn(pageTexts, "get").mockResolvedValue({ ok: true, value: null });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await get.page("faq")).status).toBe(404);
  });
});

describe("F-07 AC-021 GET /api/policies/<id> and /<version>", () => {
  it("F-07 AC-021 answers the current published version with exactly its public fields", async () => {
    const body = await json(await get.policy("release"));
    expect(Object.keys(body).sort()).toEqual(FIELDS);
    expect(body).toMatchObject({ id: "release", version: "v0.1" });
  });

  it("F-07 AC-021 never answers a newer draft, by id or by version, nor an unknown version", async () => {
    await withTermsDraft(false);
    expect((await json(await get.policy("terms")))["version"]).toBe("v0.1");
    const response = await get.version("terms", "v0.2");
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect((await get.version("terms", "v9.9")).status).toBe(404);
  });

  it("F-07 AC-021 answers a published and a retired version", async () => {
    await withTermsDraft(true);
    const published = { ...draft, policyId: undefined, id: "terms" };
    const current = await json(await get.policy("terms"));
    expect(current).toEqual({ ...published, publishedAt: at });
    const retired = await get.version("terms", "v0.1");
    expect(retired.status).toBe(200);
    const body = await json(retired);
    expect(Object.keys(body).sort()).toEqual(FIELDS);
    expect(body).toMatchObject({ id: "terms", version: "v0.1" });
  });

  it("F-07 AC-021 answers 404 for a policy with no published version", async () => {
    const { policyVersions } = await setLaunchContent();
    vi.spyOn(policyVersions, "list").mockResolvedValue({ ok: true, value: [] });
    expect((await get.policy("terms")).status).toBe(404);
  });

  it.each([
    ["an unknown policy", () => get.policy("refunds")],
    ["an unknown policy's version", () => get.version("refunds", "v0.1")],
    ["a malformed version", () => get.version("terms", "a/b")],
  ])("F-07 AC-021 answers 404 for %s without a read", async (_, call) => {
    const launch = await setLaunchContent();
    const list = vi.spyOn(launch.policyVersions, "list");
    const read = vi.spyOn(launch.policyVersions, "get");
    expect((await call()).status).toBe(404);
    expect(list).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
  });
});

const routes = { studio, page, policy, version };
const calls: [string, () => Promise<Response>][] = [
  ["/api/studio", get.studio],
  ["/api/pages/faq", () => get.page("faq")],
  ["/api/policies/terms", () => get.policy("terms")],
  ["/api/policies/terms/v0.1", () => get.version("terms", "v0.1")],
];

/** Every repository the four routes read, failing with `code`. */
function failingContent(
  launch: Repositories,
  code: "unavailable" | "invalid_document",
): Repositories {
  const failed =
    (documentType: "studioSettings" | "pageText" | "policyVersion") => () =>
      Promise.resolve({ ok: false as const, error: { code, documentType } });
  return {
    ...launch,
    studioSettings: { ...launch.studioSettings, get: failed("studioSettings") },
    pageTexts: { ...launch.pageTexts, get: failed("pageText") },
    policyVersions: {
      ...launch.policyVersions,
      get: failed("policyVersion"),
      list: failed("policyVersion"),
    },
  };
}

describe("F-07 AC-022 the content routes", () => {
  it.each(calls)(
    "F-07 AC-022 %s sends a Cache-Control header a browser may cache",
    async (_, call) => {
      const header = (await call()).headers.get("cache-control") ?? "";
      expect(header).toMatch(/\bpublic\b/);
      expect(header).toMatch(/\bmax-age=[1-9]\d*/);
      expect(header).not.toMatch(/no-store|no-cache|private/);
    },
  );

  it.each(calls)(
    "F-07 AC-022 %s answers 503 with the code and no detail when a read fails",
    async (_, call) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      for (const code of ["unavailable", "invalid_document"] as const) {
        setContentRepositories(failingContent(await setLaunchContent(), code));
        const response = await call();
        expect(response.status).toBe(503);
        expect(await response.json()).toEqual({ error: code });
        expect(response.headers.get("cache-control")).toBe("no-store");
      }
    },
  );

  it.each(Object.entries(routes))(
    "F-07 AC-022 the %s route answers 405 to all but GET and HEAD (HEAD left to Next.js, from GET)",
    (_, route) => {
      const others = ["DELETE", "OPTIONS", "PATCH", "POST", "PUT"] as const;
      expect(Object.keys(route).sort()).toEqual([...others, "GET"].sort());
      for (const method of others) {
        const response = route[method]();
        expect(response.status).toBe(405);
        expect(response.headers.get("allow")).toBe("GET, HEAD");
      }
    },
  );
});
