// @vitest-environment node
import { REVIEWS_TAG } from "@wcs/server";
import { afterEach, describe, expect, it, vi } from "vitest";

// F-22 AC-037: the reviews read is cached under the reviews tag with the one-hour expiry.
const options: unknown[] = [];

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("F-22 the cached reviews read", () => {
  it("F-22 AC-037 is cached with the reviews tag and one hour", async () => {
    vi.resetModules();
    vi.doMock("next/cache", () => ({
      unstable_cache: (
        read: () => Promise<unknown>,
        _keys: string[],
        given: unknown,
      ) => {
        options.push(given);
        return read;
      },
    }));
    vi.stubEnv("NODE_ENV", "production");
    const { publishedReviewList, setContentRepositories } =
      await import("../site/content");
    const { createMemoryRepositories } = await import("@wcs/server");
    setContentRepositories(createMemoryRepositories());
    const result = await publishedReviewList();
    expect(result).toEqual({ average: undefined, count: 0, reviews: [] });
    expect(options).toEqual([{ tags: [REVIEWS_TAG], revalidate: 3600 }]);
  });
});
