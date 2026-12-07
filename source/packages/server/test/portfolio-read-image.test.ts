import type { PortfolioPhotoDocument } from "@wcs/core";
import { describe, expect, it } from "vitest";
import {
  createMemoryImageStore,
  createAdminPortfolioImageReader,
  createMemoryRepositories,
  createPortfolioImageReader,
  launchDocuments,
  type PortfolioImageStore,
  type Repositories,
} from "../src/index";

const now = "2026-12-07T08:00:00.000Z";
const photo = launchDocuments(now).portfolioPhotos[0] as PortfolioPhotoDocument;
const bytes = new Uint8Array([1, 2, 3]);
const thumb = new Uint8Array([4, 5]);

async function setup(published = true) {
  const repositories = createMemoryRepositories();
  await repositories.portfolioPhotos.put({ ...photo, published });
  const store = createMemoryImageStore();
  await store.save(
    { id: photo.id, version: photo.imageVersion },
    { web: bytes, thumb },
  );
  return {
    repositories,
    store,
    read: createPortfolioImageReader(repositories, store),
  };
}

describe("F-10 AC-008 public image read", () => {
  it("F-10 AC-008 answers the web size and the thumbnail of a published photo", async () => {
    const { read } = await setup();
    expect(await read(photo.id, "web", photo.imageVersion)).toEqual({
      ok: true,
      value: bytes,
    });
    expect(await read(photo.id, "thumb", photo.imageVersion)).toEqual({
      ok: true,
      value: thumb,
    });
  });

  it.each([
    ["an unknown id", "nope", "web", "1"],
    ["the original size", "dog-09", "original", "1"],
    ["an unknown size", "dog-09", "large", "1"],
    ["an old image version", "dog-09", "web", "0"],
  ])(
    "F-10 AC-008 answers not_found for %s",
    async (_name, id, size, version) => {
      const { read } = await setup();
      expect(await read(id, size, version)).toEqual({
        ok: false,
        error: { code: "not_found" },
      });
    },
  );

  it("F-10 AC-008 answers not_found for an unpublished photo", async () => {
    const { read } = await setup(false);
    expect(await read(photo.id, "web", photo.imageVersion)).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
  });

  it("F-10 AC-008 answers not_found when the file is missing and unavailable when the store fails", async () => {
    const { repositories } = await setup();
    const empty = createPortfolioImageReader(
      repositories,
      createMemoryImageStore(),
    );
    expect(await empty(photo.id, "web", photo.imageVersion)).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
    const broken: PortfolioImageStore = {
      ...createMemoryImageStore(),
      read: async () => ({ ok: false, error: { code: "unavailable" } }),
    };
    expect(
      await createPortfolioImageReader(repositories, broken)(
        photo.id,
        "web",
        photo.imageVersion,
      ),
    ).toEqual({
      ok: false,
      error: { code: "unavailable" },
    });
  });

  it("F-10 AC-008 answers unavailable when the repository fails or throws", async () => {
    const { store, repositories } = await setup();
    const failing = (
      get: Repositories["portfolioPhotos"]["get"],
    ): Repositories => ({
      ...repositories,
      portfolioPhotos: { ...repositories.portfolioPhotos, get },
    });
    const down = {
      ok: false,
      error: { code: "unavailable", documentType: "portfolioPhoto" },
    } as const;
    for (const get of [
      async () => down,
      async (): Promise<never> => {
        throw new Error("x");
      },
    ]) {
      const read = createPortfolioImageReader(failing(get), store);
      expect(await read(photo.id, "web", photo.imageVersion)).toEqual({
        ok: false,
        error: { code: "unavailable" },
      });
    }
  });
});

describe("F-10 AC-018 admin image read", () => {
  it("F-10 AC-018 answers both sizes of an unpublished photo that the public read refuses", async () => {
    const { repositories, store, read } = await setup(false);
    const admin = createAdminPortfolioImageReader(repositories, store);
    const version = photo.imageVersion;
    expect(await admin(photo.id, "web", version)).toEqual({
      ok: true,
      value: bytes,
    });
    expect(await admin(photo.id, "thumb", version)).toEqual({
      ok: true,
      value: thumb,
    });
    expect(await read(photo.id, "web", version)).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
  });

  it.each([
    ["an unknown id", "nope", "web", photo.imageVersion],
    ["the original", photo.id, "original", photo.imageVersion],
    ["an unknown size", photo.id, "huge", photo.imageVersion],
    ["an old version", photo.id, "web", "old"],
  ])("F-10 AC-018 answers not_found for %s", async (_n, id, size, version) => {
    const { repositories, store } = await setup(false);
    const admin = createAdminPortfolioImageReader(repositories, store);
    expect(await admin(id, size, version)).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
  });
});
