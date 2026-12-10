import sharp from "sharp";
import { describe, expect, it } from "vitest";
import type { PortfolioPhotoDocument } from "@wcs/core";
import {
  createMemoryImageStore,
  createMemoryRepositories,
  createPortfolioChanges,
  type NewPhotoFields,
  type PortfolioImageStore,
  type PortfolioLogEntry,
  type Repositories,
} from "../src/index";
import * as samples from "./contracts/samples";

const now = "2026-12-06T09:30:00.000Z";
const [sample] = samples.portfolioPhotos;
if (!sample) throw new Error("sample photo");

const fields: NewPhotoFields = {
  description: { en: "A dog on a lawn", es: "Un perro en el césped" },
  caption: { en: "", es: "" },
  filters: ["dogs"],
  published: false,
  bestPhoto: false,
};

const upload = async () =>
  new Uint8Array(
    await sharp({
      create: { width: 1200, height: 1500, channels: 3, background: "#aa5522" },
    })
      .jpeg()
      .toBuffer(),
  );

const photo = (id: string, order: number): PortfolioPhotoDocument => ({
  ...sample,
  id,
  order,
});

async function setup(
  photos: readonly PortfolioPhotoDocument[] = [],
  overrides: (
    repositories: Repositories,
    store: PortfolioImageStore,
  ) => {
    repositories?: Repositories;
    store?: PortfolioImageStore;
  } = () => ({}),
) {
  const base = createMemoryRepositories();
  await base.portfolioFilters.put(samples.portfolioFilters);
  for (const stored of photos) await base.portfolioPhotos.put(stored);
  const memoryStore = createMemoryImageStore();
  const replaced = overrides(base, memoryStore);
  const repositories = replaced.repositories ?? base;
  const store = replaced.store ?? memoryStore;
  const tags: (readonly string[])[] = [];
  const logged: PortfolioLogEntry[] = [];
  const changes = createPortfolioChanges(
    repositories,
    store,
    (t) => {
      tags.push(t);
    },
    (entry) => logged.push(entry),
  );
  return { base, memoryStore, changes, tags, logged };
}

const listed = async (repositories: Repositories) => {
  const result = await repositories.portfolioPhotos.list();
  if (!result.ok) throw new Error("list");
  return result.value;
};

const exists = async (store: PortfolioImageStore, id: string, version = "v1") =>
  (await store.read({ id, version }, "web")).ok;

describe("F-31 adding a photo checks the stored filter list", () => {
  it("F-31 AC-012 refuses an unknown filter and stores no file and no record", async () => {
    const { base, memoryStore, changes, tags } = await setup();
    const result = await changes.addPortfolioPhoto(
      await upload(),
      { ...fields, filters: ["gone"] },
      { id: "new", imageVersion: "v1" },
      now,
    );
    expect(result).toEqual({
      ok: false,
      error: { code: "filters_unknown", path: ["filters"] },
    });
    expect(await listed(base)).toEqual([]);
    expect(await exists(memoryStore, "new")).toBe(false);
    expect(tags).toEqual([]);
  });

  it("F-31 AC-014 accepts a filter added to the list a moment ago", async () => {
    const { base, changes } = await setup();
    await base.portfolioFilters.put({
      ...samples.portfolioFilters,
      filters: [
        ...samples.portfolioFilters.filters,
        { key: "birds", name: { en: "Birds", es: "Aves" } },
      ],
    });
    const result = await changes.addPortfolioPhoto(
      await upload(),
      { ...fields, filters: ["birds"] },
      { id: "new", imageVersion: "v1" },
      now,
    );
    expect(result.ok).toBe(true);
  });
});

describe("F-10 AC-024 adding a photo", () => {
  it("F-10 AC-024 stores both files, then saves the record last in the order", async () => {
    const { base, memoryStore, changes, tags } = await setup([
      photo("a", 1),
      photo("b", 2),
    ]);
    const result = await changes.addPortfolioPhoto(
      await upload(),
      fields,
      { id: "new", imageVersion: "v1" },
      now,
    );
    expect(result).toMatchObject({
      ok: true,
      value: { id: "new", order: 3, imageVersion: "v1", published: false },
    });
    expect((await listed(base)).map((p) => p.id)).toEqual(["a", "b", "new"]);
    expect(await exists(memoryStore, "new")).toBe(true);
    expect(
      (await memoryStore.read({ id: "new", version: "v1" }, "thumb")).ok,
    ).toBe(true);
    expect(tags).toEqual([["portfolio"]]);
  });

  it("F-10 AC-024 refuses an unreadable file and writes nothing", async () => {
    const { base, memoryStore, changes, tags } = await setup();
    const result = await changes.addPortfolioPhoto(
      new Uint8Array([1, 2, 3]),
      fields,
      { id: "new", imageVersion: "v1" },
      now,
    );
    expect(result).toEqual({ ok: false, error: { code: "unsupported_type" } });
    expect(await listed(base)).toEqual([]);
    expect(await exists(memoryStore, "new")).toBe(false);
    expect(tags).toEqual([]);
  });

  it("F-10 AC-024 refuses wrong fields and stores no file", async () => {
    const { memoryStore, changes } = await setup();
    const result = await changes.addPortfolioPhoto(
      await upload(),
      { ...fields, filters: [] },
      { id: "new", imageVersion: "v1" },
      now,
    );
    expect(result).toMatchObject({ ok: false, error: { path: ["filters"] } });
    expect(await exists(memoryStore, "new")).toBe(false);
  });

  it("F-10 AC-031 removes the stored files when the record can't be saved", async () => {
    const { memoryStore, changes, tags } = await setup([], (base, store) => ({
      store,
      repositories: {
        ...base,
        portfolioPhotos: {
          ...base.portfolioPhotos,
          put: () => Promise.reject(new Error("down")),
        },
      },
    }));
    const result = await changes.addPortfolioPhoto(
      await upload(),
      fields,
      { id: "new", imageVersion: "v1" },
      now,
    );
    expect(result).toMatchObject({ ok: false, error: { code: "unavailable" } });
    expect(await exists(memoryStore, "new")).toBe(false);
    expect(tags).toEqual([]);
  });

  it("F-10 AC-031 makes no record when the store can't be written", async () => {
    const { base, changes } = await setup([], () => ({
      store: {
        ...createMemoryImageStore(),
        save: async () => ({ ok: false, error: { code: "unavailable" } }),
      },
    }));
    const result = await changes.addPortfolioPhoto(
      await upload(),
      fields,
      { id: "new", imageVersion: "v1" },
      now,
    );
    expect(result).toMatchObject({ ok: false, error: { code: "unavailable" } });
    expect(await listed(base)).toEqual([]);
  });
});

describe("F-10 AC-029 deleting a photo", () => {
  const three = [
    { ...photo("a", 1), imageVersion: "v1" },
    { ...photo("b", 2), imageVersion: "v1" },
    { ...photo("c", 3), imageVersion: "v1" },
  ];
  const withFiles = async (memoryStore: PortfolioImageStore) => {
    for (const { id } of three) {
      await memoryStore.save(
        { id, version: "v1" },
        { web: new Uint8Array([1]), thumb: new Uint8Array([2]) },
      );
    }
  };

  it("F-10 AC-029 removes the record and both files and closes up the order", async () => {
    const { base, memoryStore, changes, tags } = await setup(three);
    await withFiles(memoryStore);
    expect(await changes.deletePortfolioPhoto("b")).toEqual({
      ok: true,
      value: null,
    });
    expect((await listed(base)).map(({ id, order }) => [id, order])).toEqual([
      ["a", 1],
      ["c", 2],
    ]);
    expect(await exists(memoryStore, "b")).toBe(false);
    expect(
      (await memoryStore.read({ id: "b", version: "v1" }, "thumb")).ok,
    ).toBe(false);
    expect(await exists(memoryStore, "a")).toBe(true);
    expect(tags).toEqual([["portfolio"]]);
  });

  it("F-10 AC-029 refuses an unknown photo", async () => {
    const { changes, tags } = await setup(three);
    expect(await changes.deletePortfolioPhoto("zz")).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
    expect(tags).toEqual([]);
  });

  it("F-10 AC-030 succeeds and logs only the code and id when the files fail", async () => {
    const { base, changes, logged } = await setup(three, () => ({
      store: {
        ...createMemoryImageStore(),
        delete: async () => ({ ok: false, error: { code: "unavailable" } }),
      },
    }));
    expect(await changes.deletePortfolioPhoto("b")).toEqual({
      ok: true,
      value: null,
    });
    expect((await listed(base)).map((p) => p.id)).toEqual(["a", "c"]);
    expect(logged).toEqual([{ code: "files_not_deleted", id: "b" }]);
  });

  it("F-10 AC-030 deletes the record before the files", async () => {
    const seen: string[] = [];
    const { changes } = await setup(three, (base) => ({
      repositories: {
        ...base,
        portfolioPhotos: {
          ...base.portfolioPhotos,
          delete: async (id) => {
            seen.push("record");
            return base.portfolioPhotos.delete(id);
          },
        },
      },
      store: {
        ...createMemoryImageStore(),
        delete: async () => {
          seen.push("files");
          return { ok: true, value: undefined };
        },
      },
    }));
    await changes.deletePortfolioPhoto("a");
    expect(seen).toEqual(["record", "files"]);
  });

  it("F-10 AC-031 keeps the files when the record can't be deleted", async () => {
    const { memoryStore, changes, tags } = await setup(
      three,
      (base, store) => ({
        store,
        repositories: {
          ...base,
          portfolioPhotos: {
            ...base.portfolioPhotos,
            delete: () => Promise.reject(new Error("down")),
          },
        },
      }),
    );
    await withFiles(memoryStore);
    expect(await changes.deletePortfolioPhoto("b")).toMatchObject({
      ok: false,
      error: { code: "unavailable" },
    });
    expect(await exists(memoryStore, "b")).toBe(true);
    expect(tags).toEqual([]);
  });

  it("F-10 AC-029 still revalidates when closing up the order fails", async () => {
    const { changes, tags } = await setup(three, (base) => ({
      repositories: {
        ...base,
        portfolioPhotos: {
          ...base.portfolioPhotos,
          put: () => Promise.reject(new Error("down")),
        },
      },
    }));
    expect(await changes.deletePortfolioPhoto("a")).toMatchObject({
      ok: false,
      error: { code: "unavailable" },
    });
    expect(tags).toEqual([["portfolio"]]);
  });
});
