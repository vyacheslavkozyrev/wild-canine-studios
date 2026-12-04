// @vitest-environment node
import {
  createCatalogMock,
  createPortfolioMock,
  readers,
  type Readers,
} from "@wcs/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as route from "../app/api/portfolio/featured/route";

const override = vi.hoisted(() => ({
  readers: undefined as Readers | undefined,
}));

vi.mock("@wcs/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@wcs/server")>();
  return {
    ...actual,
    readers: () => override.readers ?? actual.readers(),
  };
});

afterEach(() => {
  override.readers = undefined;
});

const PHOTO_FIELDS = ["description", "height", "id", "imagePath", "width"];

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

  it("F-06 AC-004 returns the best photos the portfolio reader returns", async () => {
    const photos = await readers().portfolio.featuredPhotos();
    expect(await body()).toEqual({
      photos: photos.map((p) => ({
        id: p.id,
        imagePath: p.imagePath,
        width: p.width,
        height: p.height,
        description: p.description,
      })),
    });
  });

  it("F-06 AC-004 follows the reader: other photos give another answer", async () => {
    const photo = {
      id: "sample",
      imagePath: "/portfolio/sample.jpg",
      width: 800,
      height: 600,
      description: { en: "A sample photo", es: "Una foto de muestra" },
    };
    override.readers = {
      catalog: createCatalogMock(),
      portfolio: createPortfolioMock([photo]),
    };
    expect(await body()).toEqual({ photos: [photo] });
  });

  it("F-06 AC-005 contains no field other than those of AC-004, even when the reader returns more", async () => {
    const withStorageData = {
      id: "sample",
      imagePath: "/portfolio/sample.jpg",
      width: 800,
      height: 600,
      description: { en: "A sample photo", es: "Una foto de muestra" },
      storagePath: "originals/sample.jpg",
    };
    override.readers = {
      catalog: createCatalogMock(),
      portfolio: createPortfolioMock([withStorageData]),
    };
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
