import { describe, expect, it } from "vitest";
import {
  addFilter,
  filterNameProblems,
  generateFilterKey,
  removeFilter,
  renameFilter,
  reorderFilters,
  validatePortfolioFilterListDocument,
  validatePortfolioFilters,
  type PortfolioFilterItem,
} from "../src/index";

const filter = (
  key: string,
  en = key,
  es = `${key}-es`,
): PortfolioFilterItem => ({
  key,
  name: { en, es },
});
const list = (count: number) =>
  Array.from({ length: count }, (_, i) => filter(`k${i}`));
const fail = (code: string, path?: (string | number)[]) => ({
  ok: false,
  error: path === undefined ? { code } : { code, path },
});

describe("F-31 AC-001 filter list schema", () => {
  it.each([
    ["empty English name", [filter("a", "  ")], "required", [0, "name", "en"]],
    [
      "empty Spanish name",
      [{ key: "a", name: { en: "A", es: "" } }],
      "required",
      [0, "name", "es"],
    ],
    [
      "English name over 40",
      [filter("a", "x".repeat(41))],
      "too_long",
      [0, "name", "en"],
    ],
    [
      "Spanish name over 40",
      [filter("a", "A", "y".repeat(41))],
      "too_long",
      [0, "name", "es"],
    ],
    [
      "duplicate English name, any case",
      [filter("a", "Dogs"), filter("b", " dogs ")],
      "duplicate_name",
      [1, "name", "en"],
    ],
    [
      "duplicate Spanish name",
      [filter("a", "A", "Perros"), filter("b", "B", "PERROS")],
      "duplicate_name",
      [1, "name", "es"],
    ],
    [
      "duplicate key",
      [filter("a", "A"), filter("a", "B")],
      "invalid_input",
      [1, "key"],
    ],
    ["empty list", [], "invalid_count", []],
    ["13 filters", list(13), "invalid_count", []],
  ])("refuses %s", (_label, input, code, path) => {
    expect(validatePortfolioFilters(input)).toEqual(fail(code, path));
  });

  it("never carries the value in the error", () => {
    const result = validatePortfolioFilters([filter("a", "x".repeat(41))]);
    expect(JSON.stringify(result)).not.toContain("xxxx");
  });

  it.each([1, 12])("accepts a list of %i", (count) => {
    expect(validatePortfolioFilters(list(count)).ok).toBe(true);
  });

  it("trims names and checks the document", () => {
    const result = validatePortfolioFilterListDocument({
      id: "portfolioFilters",
      type: "portfolioFilters",
      filters: [filter("a", " A ")],
      updatedAt: "2026-12-08T10:00:00-06:00",
    });
    expect(result.ok && result.value.filters[0]?.name.en).toBe("A");
    expect(
      validatePortfolioFilterListDocument({ type: "portfolioFilters" }),
    ).toEqual(fail("required", ["id"]));
  });
});

describe("F-31 AC-002 generateFilterKey", () => {
  it.each([
    ["Puppy Love", [], "puppy-love"],
    ["  Café  Día!! ", [], "cafe-dia"],
    ["Dogs", ["dogs"], "dogs-2"],
    ["Dogs", ["dogs", "dogs-2"], "dogs-3"],
    ["!!!", [], "filter"],
    ["!!!", ["filter"], "filter-2"],
  ])("%j with %j gives %s", (name, taken, key) => {
    expect(generateFilterKey(name, taken)).toBe(key);
  });

  it("F-31 AC-002 uses only the English name", () => {
    const result = addFilter([filter("a")], {
      en: "Puppy Love",
      es: "Cachorros",
    });
    expect(result.ok && result.value[1]?.key).toBe("puppy-love");
  });
});

describe("F-31 AC-001 list changes", () => {
  it("adds at the end and reports the field of the new filter", () => {
    const added = addFilter([filter("a", "A", "a1")], { en: "B", es: "b1" });
    expect(added.ok && added.value.map((f) => f.key)).toEqual(["a", "b"]);
    expect(addFilter([filter("a", "A", "a1")], { en: "a", es: "b1" })).toEqual(
      fail("duplicate_name", ["name", "en"]),
    );
    expect(addFilter(list(12), { en: "New", es: "Nuevo" })).toEqual(
      fail("invalid_count", []),
    );
    expect(addFilter([filter("a")], undefined)).toEqual(
      fail("required", ["name"]),
    );
  });

  it("renames and keeps key and place", () => {
    const renamed = renameFilter([filter("a"), filter("b")], "a", {
      en: "New",
      es: "Nuevo",
    });
    expect(renamed.ok && renamed.value[0]).toEqual({
      key: "a",
      name: { en: "New", es: "Nuevo" },
    });
    expect(renameFilter([filter("a")], "zz", { en: "N", es: "N" })).toEqual(
      fail("not_found", ["key"]),
    );
    expect(
      renameFilter([filter("a"), filter("b", "B", "b1")], "a", {
        en: "b",
        es: "x",
      }),
    ).toEqual(fail("duplicate_name", ["name", "en"]));
  });

  it("reorders only by exactly the stored keys", () => {
    const stored = [filter("a"), filter("b"), filter("c")];
    const moved = reorderFilters(stored, ["c", "a", "b"]);
    expect(moved.ok && moved.value.map((f) => f.key)).toEqual(["c", "a", "b"]);
    for (const bad of [
      ["a", "b"],
      ["a", "a", "b"],
      ["a", "b", "x"],
      "abc",
      [1, 2, 3],
    ]) {
      expect(reorderFilters(stored, bad)).toEqual(
        fail("invalid_order", ["keys"]),
      );
    }
  });
});

describe("F-31 AC-010 removeFilter", () => {
  const stored = [filter("a"), filter("b")];
  it("removes an unused filter", () => {
    const result = removeFilter(stored, "b", [{ filters: ["a"] }]);
    expect(result.ok && result.value.map((f) => f.key)).toEqual(["a"]);
  });
  it("refuses a filter a photo uses", () => {
    expect(removeFilter(stored, "b", [{ filters: ["a", "b"] }])).toEqual(
      fail("filter_in_use", ["key"]),
    );
  });
  it("refuses the last filter and an unknown key", () => {
    expect(removeFilter([filter("a")], "a", [])).toEqual(
      fail("last_filter", ["key"]),
    );
    expect(removeFilter(stored, "zz", [])).toEqual(fail("not_found", ["key"]));
  });
});

describe("F-31 AC-007 AC-008 filterNameProblems", () => {
  const others = [{ en: "Dogs", es: "Perros" }];
  it("shows every wrong field at once", () => {
    expect(
      filterNameProblems({ en: "  ", es: "x".repeat(41) }, others),
    ).toEqual({ en: "required", es: "too_long" });
  });
  it("finds a duplicate per language without case, after trimming", () => {
    expect(filterNameProblems({ en: " dogs ", es: "Gatos" }, others)).toEqual({
      en: "duplicate_name",
    });
    expect(filterNameProblems({ en: "Perros", es: "perros" }, others)).toEqual({
      es: "duplicate_name",
    });
  });
  it("accepts 40 characters and a good pair", () => {
    expect(
      filterNameProblems({ en: "x".repeat(40), es: "Gatos" }, others),
    ).toEqual({});
  });
});
