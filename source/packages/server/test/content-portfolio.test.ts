import { describe, expect, it } from "vitest";
import type { PortfolioPhotoDocument } from "@wcs/core";
import {
  createAdminContentReader,
  createContentChanges,
  createContentReader,
  createMemoryRepositories,
  noReleaseReader,
  type Repositories,
} from "../src/index";
import * as samples from "./contracts/samples";

const now = "2026-12-06T09:30:00.000Z";

const [sample] = samples.portfolioPhotos;
if (!sample) throw new Error("sample photo");

const base = (id: string, order: number): PortfolioPhotoDocument => ({
  ...sample,
  id,
  order,
  published: true,
  bestPhoto: false,
  filters: ["dogs"],
});

const strip = (photo: PortfolioPhotoDocument) =>
  Object.fromEntries(
    Object.entries(photo).filter(
      ([key]) => key !== "type" && key !== "updatedAt",
    ),
  ) as Omit<PortfolioPhotoDocument, "type" | "updatedAt">;

async function setup(photos: readonly PortfolioPhotoDocument[]) {
  const repositories = createMemoryRepositories();
  for (const photo of photos) await repositories.portfolioPhotos.put(photo);
  await repositories.portfolioFilters.put(samples.portfolioFilters);
  const calls: (readonly string[])[] = [];
  const changes = createContentChanges(repositories, (tags) => {
    calls.push(tags);
  });
  return { repositories, changes, calls };
}

const stored = async (repositories: Repositories) => {
  const result = await repositories.portfolioPhotos.list();
  if (!result.ok) throw new Error("list");
  return result.value;
};

const down = () => Promise.reject(new Error("down"));
const brokenRepositories = (): Repositories => ({
  ...createMemoryRepositories(),
  portfolioPhotos: { get: down, list: down, put: down, delete: down },
});

describe("F-10 the public reader", () => {
  const photos = [
    { ...base("c", 3), filters: ["holiday"] as const },
    { ...base("a", 1), filters: ["dogs", "holiday"] as const },
    { ...base("b", 2), published: false },
  ] as PortfolioPhotoDocument[];

  it.each([
    ["all", ["a", "c"]],
    [undefined, ["a", "c"]],
    ["dogs", ["a"]],
    ["holiday", ["a", "c"]],
    ["gotcha-day", []],
  ] as const)(
    "F-10 AC-010 portfolioPhotos(%s) gives the published photos in order",
    async (filter, ids) => {
      const { repositories } = await setup(photos);
      const result =
        await createContentReader(repositories).portfolioPhotos(filter);
      expect(result).toEqual({
        ok: true,
        value: expect.any(Array),
      });
      expect(result.ok && result.value.map((p) => p.id)).toEqual(ids);
    },
  );

  it("F-10 AC-013 reports a repository that throws as unavailable", async () => {
    const result =
      await createContentReader(brokenRepositories()).portfolioPhotos();
    expect(result).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "portfolioPhoto" },
    });
  });
});

describe("F-10 the admin reader", () => {
  const photos = [
    { ...base("b", 2), published: false, sourceBookingId: "booking-1" },
    base("a", 1),
    { ...base("c", 3), sourceBookingId: "booking-2" },
  ];

  it("F-10 AC-018 lists every photo in order with its source", async () => {
    const { repositories } = await setup(photos);
    const reader = createAdminContentReader(repositories, {
      releaseChoices: async (id: string) =>
        id === "booking-1"
          ? { choice: "full_promotion", partnerSharing: { share: false } }
          : undefined,
    });
    const result = await reader.portfolioPhotos();
    expect(result.ok && result.value.map((p) => p.photo.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(result.ok && result.value.map((p) => p.source)).toEqual([
      { kind: "direct" },
      {
        kind: "session",
        release: { choice: "full_promotion", partnerSharing: { share: false } },
      },
      { kind: "session", release: null },
    ]);
  });

  it("F-10 AC-018 noReleaseReader finds no booking", async () => {
    expect(await noReleaseReader.releaseChoices("booking-1")).toBeUndefined();
    const { repositories } = await setup(photos);
    const result =
      await createAdminContentReader(repositories).portfolioPhotos();
    expect(result.ok && result.value.map((p) => p.source.kind)).toEqual([
      "direct",
      "session",
      "session",
    ]);
  });

  it("F-10 AC-020 reports a failing store or reader as unavailable", async () => {
    const error = {
      ok: false,
      error: { code: "unavailable", documentType: "portfolioPhoto" },
    };
    expect(
      await createAdminContentReader(brokenRepositories()).portfolioPhotos(),
    ).toEqual(error);
    const { repositories } = await setup(photos);
    expect(
      await createAdminContentReader(repositories, {
        releaseChoices: down,
      }).portfolioPhotos(),
    ).toEqual(error);
  });
});

describe("F-10 savePortfolioPhoto", () => {
  it("F-10 AC-031 saves the texts and flags and revalidates the portfolio", async () => {
    const photo = base("a", 1);
    const { repositories, changes, calls } = await setup([photo]);
    const result = await changes.savePortfolioPhoto(
      {
        ...strip(photo),
        description: { en: "New", es: "Nueva" },
        published: false,
      },
      now,
    );
    expect(result.ok).toBe(true);
    expect((await stored(repositories))[0]).toMatchObject({
      description: { en: "New", es: "Nueva" },
      published: false,
      updatedAt: now,
    });
    expect(calls).toEqual([["portfolio"]]);
  });

  it.each([
    ["imageVersion", { imageVersion: "2" }],
    ["width", { width: 500 }],
    ["height", { height: 500 }],
    ["sourceBookingId", { sourceBookingId: "booking-9" }],
    ["order", { order: 7 }],
  ])(
    "F-10 AC-031 refuses a change to the %s of a stored photo",
    async (field, change) => {
      const photo = base("a", 1);
      const { repositories, changes, calls } = await setup([photo]);
      const result = await changes.savePortfolioPhoto(
        { ...strip(photo), ...change },
        now,
      );
      expect(result).toEqual({
        ok: false,
        error: { code: "field_fixed", path: [field] },
      });
      expect(await stored(repositories)).toEqual([photo]);
      expect(calls).toEqual([]);
    },
  );

  it("F-10 AC-031 refuses an invalid photo and writes nothing", async () => {
    const photo = base("a", 1);
    const { repositories, changes, calls } = await setup([photo]);
    const result = await changes.savePortfolioPhoto(
      { ...strip(photo), filters: [] },
      now,
    );
    expect(result).toMatchObject({
      ok: false,
      error: { code: "required", path: ["filters"] },
    });
    expect(await stored(repositories)).toEqual([photo]);
    expect(calls).toEqual([]);
  });
});

describe("F-31 savePortfolioPhoto checks the stored filter list", () => {
  it("F-31 AC-012 refuses a filter that is not in the list and writes nothing", async () => {
    const photo = base("a", 1);
    const { repositories, changes, calls } = await setup([photo]);
    const result = await changes.savePortfolioPhoto(
      { ...strip(photo), filters: ["dogs", "gone"] },
      now,
    );
    expect(result).toEqual({
      ok: false,
      error: { code: "filters_unknown", path: ["filters"] },
    });
    expect(await stored(repositories)).toEqual([photo]);
    expect(calls).toEqual([]);
  });

  it("F-31 AC-012 refuses a save with no filter as required", async () => {
    const photo = base("a", 1);
    const { changes } = await setup([photo]);
    const result = await changes.savePortfolioPhoto(
      { ...strip(photo), filters: [] },
      now,
    );
    expect(result).toMatchObject({
      ok: false,
      error: { code: "required", path: ["filters"] },
    });
  });

  it("F-31 AC-014 accepts a filter added a moment ago and refuses one removed", async () => {
    const photo = base("a", 1);
    const { repositories, changes } = await setup([photo]);
    await repositories.portfolioFilters.put({
      ...samples.portfolioFilters,
      filters: [
        ...samples.portfolioFilters.filters,
        { key: "birds", name: { en: "Birds", es: "Aves" } },
      ],
    });
    const added = await changes.savePortfolioPhoto(
      { ...strip(photo), filters: ["birds"] },
      now,
    );
    expect(added.ok).toBe(true);
    await repositories.portfolioFilters.put({
      ...samples.portfolioFilters,
      filters: [{ key: "dogs", name: { en: "Dogs", es: "Perros" } }],
    });
    const removed = await changes.savePortfolioPhoto(
      { ...strip(photo), filters: ["birds"] },
      now,
    );
    expect(removed).toMatchObject({
      ok: false,
      error: { code: "filters_unknown" },
    });
  });

  it("F-31 AC-012 reports a failing filter list as unavailable", async () => {
    const photo = base("a", 1);
    const repositories: Repositories = {
      ...createMemoryRepositories(),
      portfolioFilters: { get: down, put: down },
    };
    const result = await createContentChanges(
      repositories,
      () => {},
    ).savePortfolioPhoto(strip(photo), now);
    expect(result).toMatchObject({ ok: false, error: { code: "unavailable" } });
  });
});

describe("F-10 savePortfolioOrder", () => {
  const photos = [base("a", 1), base("b", 2), base("c", 3)];

  it("F-10 AC-019 stores the order 1, 2, 3 and revalidates", async () => {
    const { repositories, changes, calls } = await setup(photos);
    const result = await changes.savePortfolioOrder(["c", "a", "b"], now);
    expect(result.ok && result.value.map((p) => [p.id, p.order])).toEqual([
      ["c", 1],
      ["a", 2],
      ["b", 3],
    ]);
    expect((await stored(repositories)).map((p) => p.id)).toEqual([
      "c",
      "a",
      "b",
    ]);
    expect(calls).toEqual([["portfolio"]]);
  });

  it("F-10 AC-019 closes up a gap in the stored orders", async () => {
    const { repositories, changes } = await setup([base("a", 4), base("b", 9)]);
    await changes.savePortfolioOrder(["a", "b"], now);
    expect((await stored(repositories)).map((p) => p.order)).toEqual([1, 2]);
  });

  it.each([
    ["a missing id", ["a", "b"]],
    ["an unknown id", ["a", "b", "x"]],
    ["a repeated id", ["a", "a", "b"]],
    ["an extra id", ["a", "b", "c", "a"]],
    ["no ids", []],
  ])("F-10 AC-019 refuses %s with invalid_order", async (_name, ids) => {
    const { repositories, changes, calls } = await setup(photos);
    expect(await changes.savePortfolioOrder(ids, now)).toEqual({
      ok: false,
      error: { code: "invalid_order", path: ["ids"] },
    });
    expect(await stored(repositories)).toEqual(photos);
    expect(calls).toEqual([]);
  });

  it("F-10 AC-031 puts back the photos written when a write fails", async () => {
    const { repositories, calls } = await setup(photos);
    let puts = 0;
    const flaky: Repositories = {
      ...repositories,
      portfolioPhotos: {
        ...repositories.portfolioPhotos,
        put: (document) =>
          ++puts === 2
            ? Promise.resolve({
                ok: false,
                error: { code: "unavailable", documentType: "portfolioPhoto" },
              })
            : repositories.portfolioPhotos.put(document),
      },
    };
    const result = await createContentChanges(flaky, (tags) => {
      calls.push(tags);
    }).savePortfolioOrder(["c", "b", "a"], now);
    expect(result.ok).toBe(false);
    expect(await stored(repositories)).toEqual(photos);
    expect(calls).toEqual([]);
  });

  it("F-10 AC-031 puts back the written photos when a write throws, and keeps going when a put-back fails", async () => {
    const { repositories, calls } = await setup(photos);
    let puts = 0;
    const flaky: Repositories = {
      ...repositories,
      portfolioPhotos: {
        ...repositories.portfolioPhotos,
        put: (document) => {
          puts += 1;
          if (puts === 2) return Promise.reject(new Error("down"));
          if (puts === 3) return Promise.reject(new Error("still down"));
          return repositories.portfolioPhotos.put(document);
        },
      },
    };
    // Every photo moves: the 2nd put throws, the put-back of the 1st throws too.
    const result = await createContentChanges(flaky, (tags) => {
      calls.push(tags);
    }).savePortfolioOrder(["c", "a", "b"], now);
    expect(result).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "portfolioPhoto" },
    });
    expect(puts).toBe(3);
    expect(calls).toEqual([]);
  });

  it("F-10 AC-031 restores every written photo when the last write throws", async () => {
    const { repositories } = await setup(photos);
    let puts = 0;
    const flaky: Repositories = {
      ...repositories,
      portfolioPhotos: {
        ...repositories.portfolioPhotos,
        put: (document) =>
          ++puts === 3
            ? Promise.reject(new Error("down"))
            : repositories.portfolioPhotos.put(document),
      },
    };
    const result = await createContentChanges(
      flaky,
      () => {},
    ).savePortfolioOrder(["c", "a", "b"], now);
    expect(result.ok).toBe(false);
    expect(await stored(repositories)).toEqual(photos);
  });
});
