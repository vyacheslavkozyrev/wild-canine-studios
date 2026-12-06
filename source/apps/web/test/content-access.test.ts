// @vitest-environment node
import {
  createContentChanges,
  createMemoryRepositories,
  seedContent,
  type Repositories,
} from "@wcs/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Next's data cache, faked: an entry per key, dropped when one of its tags is
// revalidated; a thrown read leaves no entry, as in `unstable_cache`.
const cache = {
  entries: new Map<string, { value: unknown; tags: readonly string[] }>(),
  revalidated: [] as unknown[][],
};

vi.resetModules();
vi.doMock("next/cache", () => ({
  unstable_cache:
    (
      read: () => Promise<unknown>,
      keyParts: string[],
      { tags }: { tags: string[] },
    ) =>
    async () => {
      const key = keyParts.join("|");
      const entry = cache.entries.get(key);
      if (entry !== undefined) return entry.value;
      const value = await read();
      cache.entries.set(key, { value, tags });
      return value;
    },
  revalidateTag: (...args: unknown[]) => {
    cache.revalidated.push(args);
    for (const [key, entry] of cache.entries) {
      if (entry.tags.includes(args[0] as string)) cache.entries.delete(key);
    }
  },
}));
const content = await import("../site/content");
const { revalidateContent } = await import("../site/revalidate");

const now = "2026-12-05T10:00:00.000Z";
let repositories: Repositories;

beforeEach(async () => {
  cache.entries.clear();
  cache.revalidated = [];
  repositories = createMemoryRepositories();
  await seedContent(repositories, now);
  content.setContentRepositories(repositories);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("F-07 AC-019 cached reads and their tags", () => {
  it.each([
    ["studioSettings", () => content.studioSettings(), ["studio"]],
    ["pageText", () => content.pageText("faq"), ["page:faq"]],
    [
      "publishedPolicyVersion",
      () => content.publishedPolicyVersion("release"),
      ["policy:release"],
    ],
    ["activeServices", () => content.activeServices(), ["catalog"]],
    ["pricingSettings", () => content.pricingSettings(), ["catalog"]],
    ["featuredPhotos", () => content.featuredPhotos(), ["portfolio"]],
  ] as const)(
    "F-07 AC-019 %s is cached with the tags its changes revalidate",
    async (_name, read, tags) => {
      await read();
      expect([...cache.entries.values()].map((entry) => entry.tags)).toEqual([
        tags,
      ]);
    },
  );

  it("F-07 AC-019 after a change, the next read of the tagged page has the new value", async () => {
    const before = await content.studioSettings();
    const faq = await content.pageText("faq");
    const changes = createContentChanges(repositories, revalidateContent);
    const saved = await changes.saveStudioSettings(
      { ...before, phone: "(847) 555-0199" },
      now,
    );
    expect(saved.ok).toBe(true);
    expect(cache.revalidated).toEqual([["studio", { expire: 0 }]]);
    expect((await content.studioSettings()).phone).toBe("(847) 555-0199");
    // Another tag's entry is kept: the FAQ is not read again.
    const get = vi.spyOn(repositories.pageTexts, "get");
    expect(await content.pageText("faq")).toEqual(faq);
    expect(get).not.toHaveBeenCalled();
  });
});

describe("F-07 AC-020 a failed read reaches the error page and is not cached", () => {
  it.each([
    ["unavailable", { ok: false, error: { code: "unavailable" } }],
    ["invalid_document", { ok: false, error: { code: "invalid_document" } }],
    ["not_found", { ok: true, value: null }],
  ] as const)(
    "F-07 AC-020 a %s studio settings read is thrown, logged by type and code, and read again next time",
    async (code, failure) => {
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const get = vi
        .spyOn(repositories.studioSettings, "get")
        .mockResolvedValueOnce(
          failure.ok
            ? failure
            : {
                ok: false,
                error: { ...failure.error, documentType: "studioSettings" },
              },
        );
      await expect(content.studioSettings()).rejects.toMatchObject({
        name: "ContentReadError",
        error: { code, documentType: "studioSettings" },
      });
      expect(log.mock.calls).toEqual([
        [`content read failed: studioSettings ${code}`],
      ]);
      expect(cache.entries.size).toBe(0);
      expect((await content.studioSettings()).id).toBe("studioSettings");
      expect(get).toHaveBeenCalledTimes(2);
    },
  );
});

describe("F-07 AC-016 a policy with no published version", () => {
  it("F-07 AC-016 reads as null, cached under the policy's tag", async () => {
    vi.spyOn(repositories.policyVersions, "list").mockResolvedValue({
      ok: true,
      value: [],
    });
    expect(await content.publishedPolicyVersion("terms")).toBeNull();
    expect([...cache.entries.values()].map((entry) => entry.tags)).toEqual([
      ["policy:terms"],
    ]);
  });

  it.each(["unavailable", "invalid_document"] as const)(
    "F-07 AC-020 a %s policy read is still thrown and not cached",
    async (code) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      vi.spyOn(repositories.policyVersions, "list").mockResolvedValue({
        ok: false,
        error: { code, documentType: "policyVersion" },
      });
      await expect(
        content.publishedPolicyVersion("terms"),
      ).rejects.toMatchObject({ error: { code } });
      expect(cache.entries.size).toBe(0);
    },
  );
});
