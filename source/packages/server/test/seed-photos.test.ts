import { describe, expect, it } from "vitest";
import {
  createMemoryImageStore,
  createMemoryRepositories,
  launchDocuments,
  seedContent,
} from "../src/index";
import { readPhotoAsset as readAsset } from "../src/seed/photo-assets";

const now = "2026-12-07T08:00:00.000Z";
const launch = launchDocuments(now);

describe("F-10 AC-034 the seed stores the launch photos", () => {
  it("F-10 AC-034 stores both files of the six photos and creates their records", async () => {
    const repositories = createMemoryRepositories();
    const store = createMemoryImageStore();
    const report = await seedContent(repositories, now, { store, readAsset });
    expect(report.portfolioPhoto).toEqual({ created: 6, kept: 0 });
    expect(await repositories.portfolioPhotos.list()).toEqual({
      ok: true,
      value: launch.portfolioPhotos,
    });
    for (const photo of launch.portfolioPhotos) {
      expect(photo).toMatchObject({
        filters: ["dogs"],
        published: true,
        bestPhoto: true,
      });
      for (const kind of ["web", "thumb"] as const) {
        const file = await store.read(
          { id: photo.id, version: photo.imageVersion },
          kind,
        );
        expect(file.ok && file.value.length > 0).toBe(true);
        // Processed files are JPEG.
        expect(
          file.ok && file.value[0] === 0xff && file.value[1] === 0xd8,
        ).toBe(true);
      }
    }
  });

  it("F-10 AC-034 changes nothing on a second run and keeps a file already there", async () => {
    const repositories = createMemoryRepositories();
    const store = createMemoryImageStore();
    await seedContent(repositories, now, { store, readAsset });
    const key = { id: "dog-09", version: "1" };
    const mine = new Uint8Array([9, 9, 9]);
    await store.save(key, { web: mine, thumb: mine });
    const before = await repositories.portfolioPhotos.list();
    const report = await seedContent(repositories, "2026-12-08T08:00:00.000Z", {
      store,
      readAsset,
    });
    expect(report.portfolioPhoto).toEqual({ created: 0, kept: 6 });
    expect(await repositories.portfolioPhotos.list()).toEqual(before);
    expect(await store.read(key, "web")).toEqual({ ok: true, value: mine });
  });

  it("F-10 AC-034 keeps a file already there when the record is missing", async () => {
    const repositories = createMemoryRepositories();
    const store = createMemoryImageStore();
    const mine = new Uint8Array([7]);
    await store.save(
      { id: "dog-06", version: "1" },
      { web: mine, thumb: mine },
    );
    await seedContent(repositories, now, { store, readAsset });
    expect(await store.read({ id: "dog-06", version: "1" }, "web")).toEqual({
      ok: true,
      value: mine,
    });
  });

  it("F-10 AC-034 stops naming the photo and code when the store is down", async () => {
    const down = {
      ...createMemoryImageStore(),
      read: async () =>
        ({ ok: false, error: { code: "unavailable" } }) as const,
    };
    await expect(
      seedContent(createMemoryRepositories(), now, { store: down, readAsset }),
    ).rejects.toThrow('seed of portfolioPhoto "dog-09" failed: unavailable');
  });
});
