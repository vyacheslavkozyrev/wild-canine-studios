// @vitest-environment node
import { createMemoryImageStore, type PortfolioImageStore } from "@wcs/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as route from "../app/api/portfolio/images/[id]/[size]/route";
import { setPortfolioImageStore } from "../site/content";
import {
  launchPhotos,
  setCatalogContent,
  setLaunchContent,
} from "./content-helpers";

const [photo] = launchPhotos;
if (photo === undefined) throw new Error("the launch content has no photo");
const WEB = Uint8Array.from([1, 2, 3]);
const THUMB = Uint8Array.from([4, 5]);

async function get(id: string, size: string, version: string | null) {
  const query = version === null ? "" : `?v=${version}`;
  return route.GET(
    new Request(`http://localhost/api/portfolio/images/${id}/${size}${query}`),
    { params: Promise.resolve({ id, size }) },
  );
}

beforeEach(async () => {
  await setLaunchContent();
  const store = createMemoryImageStore();
  await store.save(
    { id: photo.id, version: photo.imageVersion },
    { web: WEB, thumb: THUMB },
  );
  setPortfolioImageStore(store);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("F-10 GET /api/portfolio/images/<id>/<size>", () => {
  it("F-10 AC-008 answers the web size as an immutable JPEG", async () => {
    const response = await get(photo.id, "web", photo.imageVersion);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect(response.headers.get("cache-control")).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(WEB);
  });

  it("F-10 AC-008 answers the thumbnail", async () => {
    const response = await get(photo.id, "thumb", photo.imageVersion);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(THUMB);
  });

  it.each([
    ["an unknown id", "nope", "web", photo.imageVersion],
    ["the original", photo.id, "original", photo.imageVersion],
    ["an unknown size", photo.id, "huge", photo.imageVersion],
    ["an old version", photo.id, "web", "old"],
    ["no version", photo.id, "web", null],
  ])("F-10 AC-008 answers 404 for %s", async (_name, id, size, version) => {
    const response = await get(id, size, version);
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("F-10 AC-008 answers 404 for an unpublished photo", async () => {
    await setCatalogContent({
      photos: [{ ...photo, published: false }],
    });
    const response = await get(photo.id, "web", photo.imageVersion);
    expect(response.status).toBe(404);
  });

  it("F-10 AC-009 answers 503 without caching headers when the store fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken: PortfolioImageStore = {
      ...createMemoryImageStore(),
      read: async () => ({ ok: false, error: { code: "unavailable" } }),
    };
    setPortfolioImageStore(broken);
    const response = await get(photo.id, "web", photo.imageVersion);
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(error).toHaveBeenCalledWith(
      "portfolio image read failed: unavailable",
    );
  });

  it("F-10 AC-008 refuses other methods", async () => {
    expect(route.POST().status).toBe(405);
  });
});
