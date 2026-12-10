// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import * as route from "../app/api/portfolio/featured/route";
import { photoImageSize, photoImageUrl } from "../site/photo-image";
import { setContentRepositories } from "../site/content";
import {
  failingRead,
  launchPhotos,
  setCatalogContent,
  setLaunchContent,
} from "./content-helpers";

afterEach(async () => {
  vi.restoreAllMocks();
  await setLaunchContent();
});

const PHOTO_FIELDS = [
  "caption",
  "description",
  "filters",
  "id",
  "thumb",
  "web",
];

interface PortfolioBody {
  photos: Record<string, unknown>[];
}

async function body(): Promise<PortfolioBody> {
  return (await (await route.GET()).json()) as PortfolioBody;
}

describe("F-06 GET /api/portfolio/featured", () => {
  it("F-06 AC-004 answers 200 with JSON", async () => {
    const response = await route.GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^application\/json/);
  });

  it("F-07 AC-021 F-06 AC-004 returns the best photos of the repositories", async () => {
    expect(await body()).toEqual({
      photos: launchPhotos.map((p) => ({
        id: p.id,
        description: p.description,
        caption: p.caption,
        filters: p.filters,
        web: { url: photoImageUrl(p, "web"), ...photoImageSize(p, "web") },
        thumb: {
          url: photoImageUrl(p, "thumb"),
          ...photoImageSize(p, "thumb"),
        },
      })),
    });
  });

  it("F-31 AC-018 the filters of a photo are keys only: no names, counts or admin data leave the server", async () => {
    const { photos } = await body();
    for (const photo of photos) {
      expect(Object.keys(photo).sort()).toEqual(PHOTO_FIELDS);
      const filters = photo.filters as unknown[];
      expect(filters.length).toBeGreaterThan(0);
      for (const key of filters) expect(typeof key).toBe("string");
    }
    expect(Object.keys(await body())).toEqual(["photos"]);
  });

  it("F-07 AC-021 F-06 AC-004 follows the repositories: other photos give another answer", async () => {
    const photo = {
      id: "sample",
      imageVersion: "7",
      width: 800,
      height: 600,
      description: { en: "A sample photo", es: "Una foto de muestra" },
    };
    const [launch] = launchPhotos;
    if (!launch) throw new Error("the launch content has photos");
    await setCatalogContent({ photos: [{ ...launch, ...photo }] });
    expect(await body()).toEqual({
      photos: [
        {
          id: "sample",
          description: photo.description,
          caption: launch.caption,
          filters: launch.filters,
          web: {
            url: "/api/portfolio/images/sample/web?v=7",
            width: 800,
            height: 600,
          },
          thumb: {
            url: "/api/portfolio/images/sample/thumb?v=7",
            width: 600,
            height: 450,
          },
        },
      ],
    });
  });

  it("F-10 AC-033 F-06 AC-005 contains no field other than those of AC-004, even when the repository holds more", async () => {
    const withStorageData = {
      id: "sample",
      width: 800,
      height: 600,
      description: { en: "A sample photo", es: "Una foto de muestra" },
      storagePath: "originals/sample.jpg",
      sourceBookingId: "booking-1",
    };
    const [launch] = launchPhotos;
    if (!launch) throw new Error("the launch content has photos");
    await setCatalogContent({ photos: [{ ...launch, ...withStorageData }] });
    const result = await body();
    expect(Object.keys(result)).toEqual(["photos"]);
    for (const photo of result.photos) {
      expect(Object.keys(photo).sort()).toEqual(PHOTO_FIELDS);
      expect(Object.keys(photo["description"] as object).sort()).toEqual([
        "en",
        "es",
      ]);
    }
  });

  it.each(["unavailable", "invalid_document"] as const)(
    "F-07 AC-022 answers 503 with the code and no detail when the photos read is %s",
    async (code) => {
      const launch = await setLaunchContent();
      setContentRepositories({
        ...launch,
        ...failingRead("portfolioPhotos", code),
      });
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const response = await route.GET();
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: code });
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(log).toHaveBeenCalledWith(expect.stringContaining(code));
    },
  );

  it("F-06 AC-005 sends a Cache-Control header a browser may cache", async () => {
    const header = (await route.GET()).headers.get("cache-control") ?? "";
    expect(header).toMatch(/\bpublic\b/);
    expect(header).toMatch(/\bmax-age=[1-9]\d*/);
    expect(header).not.toMatch(/no-store|no-cache|private/);
  });

  it.each(["POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const)(
    "F-06 AC-005 answers %s with 405, allowing GET and HEAD",
    (method) => {
      const response = route[method]();
      expect(response.status).toBe(405);
      expect(response.headers.get("allow")).toBe("GET, HEAD");
    },
  );

  it("F-06 AC-005 leaves HEAD to Next.js, which answers it from GET", () => {
    expect(Object.keys(route).sort()).toEqual([
      "DELETE",
      "GET",
      "OPTIONS",
      "PATCH",
      "POST",
      "PUT",
    ]);
  });
});
