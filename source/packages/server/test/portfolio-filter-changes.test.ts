import { describe, expect, it } from "vitest";
import {
  PORTFOLIO_FILTERS_ID,
  type PortfolioFilterItem,
  type PortfolioPhotoDocument,
} from "@wcs/core";
import {
  createMemoryRepositories,
  createPortfolioFilterChanges,
  type Repositories,
} from "../src/index";
import * as samples from "./contracts/samples";

const now = "2026-12-09T10:00:00.000Z";
const later = "2026-12-09T11:00:00.000Z";
const [first] = samples.portfolioPhotos;
if (!first) throw new Error("sample photo");
const sample: PortfolioPhotoDocument = first;

const filter = (key: string, en: string, es: string): PortfolioFilterItem => ({
  key,
  name: { en, es },
});
const launch = [
  filter("dogs", "Dogs", "Perros"),
  filter("cats", "Cats", "Gatos"),
  filter("holiday", "Holiday", "Fiesta"),
];

async function setup(
  list: readonly PortfolioFilterItem[] = launch,
  photoFilters: readonly string[][] = [],
  override: (r: Repositories) => Repositories = (r) => r,
) {
  const base = createMemoryRepositories();
  if (list.length > 0) {
    await base.portfolioFilters.put({
      id: PORTFOLIO_FILTERS_ID,
      type: "portfolioFilters",
      filters: list,
      updatedAt: now,
    });
  }
  for (const [i, filters] of photoFilters.entries()) {
    const doc: PortfolioPhotoDocument = {
      ...sample,
      id: `photo-${String(i)}`,
      order: i,
      filters,
    };
    await base.portfolioPhotos.put(doc);
  }
  const tags: (readonly string[])[] = [];
  const changes = createPortfolioFilterChanges(override(base), (t) => {
    tags.push(t);
  });
  const stored = async () => {
    const found = await base.portfolioFilters.get();
    if (!found.ok) throw new Error("get");
    return found.value;
  };
  return { changes, tags, stored };
}

const failing = (r: Repositories): Repositories => ({
  ...r,
  portfolioFilters: {
    get: r.portfolioFilters.get,
    put: () =>
      Promise.resolve({
        ok: false,
        error: { code: "unavailable", documentType: "portfolioFilters" },
      }),
  },
});

describe("F-31 AC-007 adding a filter", () => {
  it("F-31 AC-005 AC-007 adds at the end with a made key and revalidates portfolio", async () => {
    const { changes, tags, stored } = await setup();
    const result = await changes.addPortfolioFilter(
      { en: "Pet Portraits", es: "Retratos" },
      later,
    );
    expect(result).toMatchObject({ ok: true });
    const doc = await stored();
    expect(doc?.filters.map((f) => f.key)).toEqual([
      "dogs",
      "cats",
      "holiday",
      "pet-portraits",
    ]);
    expect(doc?.updatedAt).toBe(later);
    expect(tags).toEqual([["portfolio"]]);
  });

  it("F-31 AC-007 refuses a 13th filter and stores nothing", async () => {
    const twelve = Array.from({ length: 12 }, (_, i) =>
      filter(`f${String(i)}`, `En ${String(i)}`, `Es ${String(i)}`),
    );
    const { changes, tags, stored } = await setup(twelve);
    const result = await changes.addPortfolioFilter(
      { en: "Extra", es: "Extra es" },
      later,
    );
    expect(result).toMatchObject({
      ok: false,
      error: { code: "invalid_count" },
    });
    expect((await stored())?.filters).toHaveLength(12);
    expect(tags).toEqual([]);
  });

  it.each([
    [{ en: "", es: "Algo" }, "required", ["name", "en"]],
    [{ en: "x".repeat(41), es: "Algo" }, "too_long", ["name", "en"]],
    [{ en: "dogs", es: "Algo" }, "duplicate_name", ["name", "en"]],
    [{ en: "Algo", es: "perros" }, "duplicate_name", ["name", "es"]],
  ])("F-31 AC-007 refuses %j", async (name, code, path) => {
    const { changes, tags, stored } = await setup();
    const result = await changes.addPortfolioFilter(name, later);
    expect(result).toMatchObject({ ok: false, error: { code, path } });
    expect((await stored())?.filters).toEqual(launch);
    expect(tags).toEqual([]);
  });

  it("F-31 AC-011 reports a list that is not stored as not_found", async () => {
    const { changes } = await setup([]);
    expect(
      await changes.addPortfolioFilter({ en: "A", es: "B" }, later),
    ).toMatchObject({ ok: false, error: { code: "not_found" } });
  });

  it("F-31 AC-007 reports a failed write as unavailable and does not revalidate", async () => {
    const { changes, tags } = await setup(launch, [], failing);
    expect(
      await changes.addPortfolioFilter({ en: "A", es: "B" }, later),
    ).toMatchObject({ ok: false, error: { code: "unavailable" } });
    expect(tags).toEqual([]);
  });
});

describe("F-31 AC-008 renaming a filter", () => {
  it("F-31 AC-008 keeps the key and the place", async () => {
    const { changes, tags, stored } = await setup();
    const result = await changes.renamePortfolioFilter(
      "cats",
      { en: "Kittens", es: "Gatitos" },
      later,
    );
    expect(result).toMatchObject({ ok: true });
    expect((await stored())?.filters).toEqual([
      launch[0],
      filter("cats", "Kittens", "Gatitos"),
      launch[2],
    ]);
    expect(tags).toEqual([["portfolio"]]);
  });

  it("F-31 AC-008 refuses a duplicate name and an unknown key", async () => {
    const { changes, tags, stored } = await setup();
    expect(
      await changes.renamePortfolioFilter(
        "cats",
        { en: "DOGS", es: "Gatos" },
        later,
      ),
    ).toMatchObject({ ok: false, error: { code: "duplicate_name" } });
    expect(
      await changes.renamePortfolioFilter("nope", { en: "A", es: "B" }, later),
    ).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect((await stored())?.filters).toEqual(launch);
    expect(tags).toEqual([]);
  });

  it("F-31 AC-008 a failed save stores nothing", async () => {
    const { changes, tags } = await setup(launch, [], failing);
    expect(
      await changes.renamePortfolioFilter("cats", { en: "A", es: "B" }, later),
    ).toMatchObject({ ok: false, error: { code: "unavailable" } });
    expect(tags).toEqual([]);
  });
});

describe("F-31 AC-009 reordering", () => {
  it("F-31 AC-009 saves the new order", async () => {
    const { changes, tags, stored } = await setup();
    const result = await changes.reorderPortfolioFilters(
      ["holiday", "dogs", "cats"],
      later,
    );
    expect(result).toMatchObject({ ok: true });
    expect((await stored())?.filters.map((f) => f.key)).toEqual([
      "holiday",
      "dogs",
      "cats",
    ]);
    expect(tags).toEqual([["portfolio"]]);
  });

  it.each([
    [["dogs", "cats"]],
    [["dogs", "cats", "cats"]],
    [["dogs", "cats", "other"]],
    [["dogs", "cats", "holiday", "dogs"]],
    ["dogs"],
  ])("F-31 AC-009 refuses %j with invalid_order", async (keys) => {
    const { changes, tags, stored } = await setup();
    expect(await changes.reorderPortfolioFilters(keys, later)).toMatchObject({
      ok: false,
      error: { code: "invalid_order" },
    });
    expect((await stored())?.filters).toEqual(launch);
    expect(tags).toEqual([]);
  });
});

describe("F-31 AC-010 removing a filter", () => {
  it("F-31 AC-010 removes an unused filter", async () => {
    const { changes, tags, stored } = await setup(launch, [["dogs"], ["cats"]]);
    expect(await changes.removePortfolioFilter("holiday", later)).toMatchObject(
      { ok: true },
    );
    expect((await stored())?.filters.map((f) => f.key)).toEqual([
      "dogs",
      "cats",
    ]);
    expect(tags).toEqual([["portfolio"]]);
  });

  it("F-31 AC-010 refuses a filter used by a photo, published or not", async () => {
    const { changes, tags, stored } = await setup(launch, [
      ["dogs", "holiday"],
    ]);
    expect(await changes.removePortfolioFilter("holiday", later)).toMatchObject(
      { ok: false, error: { code: "filter_in_use" } },
    );
    expect((await stored())?.filters).toEqual(launch);
    expect(tags).toEqual([]);
  });

  it("F-31 AC-010 refuses the last filter", async () => {
    const { changes, tags, stored } = await setup([launch[0] as never]);
    expect(await changes.removePortfolioFilter("dogs", later)).toMatchObject({
      ok: false,
      error: { code: "last_filter" },
    });
    expect((await stored())?.filters).toHaveLength(1);
    expect(tags).toEqual([]);
  });

  it("F-31 AC-010 refuses an unknown key", async () => {
    const { changes } = await setup();
    expect(await changes.removePortfolioFilter("nope", later)).toMatchObject({
      ok: false,
      error: { code: "not_found" },
    });
  });

  it("F-31 AC-010 a photo list that cannot be read stores nothing", async () => {
    const { changes, tags, stored } = await setup(launch, [], (r) => ({
      ...r,
      portfolioPhotos: {
        ...r.portfolioPhotos,
        list: () =>
          Promise.resolve({
            ok: false,
            error: { code: "unavailable", documentType: "portfolioPhoto" },
          }),
      },
    }));
    expect(await changes.removePortfolioFilter("holiday", later)).toMatchObject(
      { ok: false, error: { code: "unavailable" } },
    );
    expect((await stored())?.filters).toEqual(launch);
    expect(tags).toEqual([]);
  });
});

describe("F-31 AC-011 revalidation", () => {
  it("F-31 AC-011 every successful change revalidates the portfolio tag, which the portfolio page, admin photo forms and home page read", async () => {
    const { changes, tags } = await setup();
    await changes.addPortfolioFilter({ en: "New", es: "Nuevo" }, later);
    await changes.renamePortfolioFilter("new", { en: "N", es: "M" }, later);
    await changes.reorderPortfolioFilters(
      ["new", "dogs", "cats", "holiday"],
      later,
    );
    await changes.removePortfolioFilter("new", later);
    expect(tags).toEqual([
      ["portfolio"],
      ["portfolio"],
      ["portfolio"],
      ["portfolio"],
    ]);
  });
});
