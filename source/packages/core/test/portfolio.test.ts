import { describe, expect, it } from "vitest";
import type { PortfolioPhotoDocument } from "../src/index";
import {
  MAX_UPLOAD_BYTES,
  MIN_UPLOAD_LONG_EDGE,
  bestPhotos,
  checkPhotoFilters,
  checkPortfolioOrder,
  checkUpload,
  detectImageType,
  parseFilter,
  parseFilterChoice,
  placeNewPhoto,
  publishedPhotos,
} from "../src/index";

const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0];
const WEBP = [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50];
const fail = (code: string, path?: string[]) => ({
  ok: false,
  error: path === undefined ? { code } : { code, path },
});

describe("F-10 AC-002 detectImageType", () => {
  it.each([
    ["jpeg", JPEG, "image/jpeg"],
    ["png", PNG, "image/png"],
    ["webp", WEBP, "image/webp"],
    ["gif", [0x47, 0x49, 0x46, 0x38, 0x39, 0x61], null],
    [
      "riff but not webp",
      [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41],
      null,
    ],
    ["text", [0x68, 0x69], null],
    ["empty", [], null],
  ])("judges %s from its first bytes", (_name, bytes, expected) => {
    expect(detectImageType(new Uint8Array(bytes))).toBe(expected);
  });
});

describe("F-10 AC-002 checkUpload", () => {
  const ok = (bytes: number, longEdge: number) => ({
    type: "image/jpeg" as const,
    bytes,
    longEdge,
  });

  it.each([
    ["at the size limit", ok(MAX_UPLOAD_BYTES, 2000), null],
    ["one byte over", ok(MAX_UPLOAD_BYTES + 1, 2000), "too_large"],
    ["at the edge limit", ok(1000, MIN_UPLOAD_LONG_EDGE), null],
    ["one pixel short", ok(1000, MIN_UPLOAD_LONG_EDGE - 1), "too_small"],
    [
      "no type",
      { type: null, bytes: 1000, longEdge: 2000 },
      "unsupported_type",
    ],
    [
      "no type wins over size",
      { type: null, bytes: MAX_UPLOAD_BYTES + 1, longEdge: 1 },
      "unsupported_type",
    ],
  ])("%s", (_name, upload, expected) => {
    const result = checkUpload(upload);
    if (expected === null) {
      expect(result).toEqual({ ok: true, value: "image/jpeg" });
    } else {
      expect(result).toEqual(fail(expected));
    }
  });

  it("F-10 AC-002 accepts png and webp", () => {
    for (const type of ["image/png", "image/webp"] as const) {
      expect(checkUpload({ type, bytes: 10, longEdge: 1000 })).toEqual({
        ok: true,
        value: type,
      });
    }
  });
});

function photo(
  id: string,
  order: number,
  extra: Partial<PortfolioPhotoDocument> = {},
): PortfolioPhotoDocument {
  return {
    id,
    type: "portfolioPhoto",
    width: 1000,
    height: 1000,
    description: { en: "d", es: "d" },
    caption: { en: "", es: "" },
    filters: ["dogs"],
    imageVersion: "1",
    order,
    published: true,
    bestPhoto: false,
    updatedAt: "2026-12-05T10:00:00.000Z",
    ...extra,
  };
}

const photos = [
  photo("c", 3, { filters: ["holiday", "dogs"], bestPhoto: true }),
  photo("a", 1, { bestPhoto: true }),
  photo("hidden", 2, { published: false, bestPhoto: true }),
  photo("b", 4, { filters: ["gotcha-day"] }),
];
const ids = (list: readonly PortfolioPhotoDocument[]) => list.map((p) => p.id);

describe("F-10 AC-003 public selection", () => {
  it("lists published photos in order", () => {
    expect(ids(publishedPhotos(photos))).toEqual(["a", "c", "b"]);
    expect(ids(publishedPhotos(photos, "all"))).toEqual(["a", "c", "b"]);
  });

  it.each([
    ["dogs", ["a", "c"]],
    ["holiday", ["c"]],
    ["gotcha-day", ["b"]],
    ["pets-with-people", []],
  ] as const)("filters by %s, multi-filter photos in each", (f, expected) => {
    expect(ids(publishedPhotos(photos, f))).toEqual(expected);
  });

  it("lists best photos: published and marked, in order", () => {
    expect(ids(bestPhotos(photos))).toEqual(["a", "c"]);
  });

  it("does not change its input", () => {
    publishedPhotos(photos);
    expect(ids(photos)).toEqual(["c", "a", "hidden", "b"]);
  });

  it.each([
    ["dogs", "dogs"],
    ["holiday", "holiday"],
    ["all", "all"],
    ["nope", "all"],
    [undefined, "all"],
    [null, "all"],
    [["dogs"], "all"],
  ])("parseFilter(%j) is %s", (value, expected) => {
    expect(parseFilter(value)).toBe(expected);
  });
});

describe("F-10 AC-003 checkPortfolioOrder", () => {
  it("numbers the photos from 1 in the order given", () => {
    expect(checkPortfolioOrder(["b", "a"], ["a", "b"])).toEqual({
      ok: true,
      value: [
        { id: "b", order: 1 },
        { id: "a", order: 2 },
      ],
    });
  });

  it.each([
    ["a missing id", ["a"]],
    ["an extra id", ["a", "b", "c"]],
    ["a repeated id", ["a", "a"]],
    ["an unknown id", ["a", "x"]],
    ["a non-text id", ["a", 2]],
    ["not a list", "a,b"],
    ["nothing", undefined],
  ])("refuses %s", (_name, ordered) => {
    expect(checkPortfolioOrder(ordered, ["a", "b"])).toEqual(
      fail("invalid_order", ["ids"]),
    );
  });
});

describe("F-10 AC-003 placeNewPhoto", () => {
  it("puts the photo last with the given id", () => {
    expect(placeNewPhoto(photos, "new-1")).toEqual({ id: "new-1", order: 5 });
  });

  it("starts at 1 for an empty portfolio", () => {
    expect(placeNewPhoto([], "first")).toEqual({ id: "first", order: 1 });
  });
});

const list = [
  { key: "dogs", name: { en: "Dogs", es: "Perros" } },
  { key: "cats", name: { en: "Cats", es: "Gatos" } },
];

describe("F-31 AC-003 photo filters and the list", () => {
  it.each([
    [["dogs"], { ok: true, value: ["dogs"] }],
    [["dogs", "cats"], { ok: true, value: ["dogs", "cats"] }],
    [["birds"], fail("filters_unknown", ["filters"])],
    [["dogs", "birds"], fail("filters_unknown", ["filters"])],
    [["dogs", "dogs"], fail("invalid_input", ["filters"])],
    [[], fail("required", ["filters"])],
    [undefined, fail("required", ["filters"])],
    [[1], fail("invalid_input", ["filters"])],
  ])("checkPhotoFilters(%j)", (filters, expected) => {
    expect(checkPhotoFilters(filters, list)).toEqual(expected);
  });

  it.each([
    ["dogs", "dogs"],
    ["cats", "cats"],
    ["holiday", "all"],
    ["all", "all"],
    [undefined, "all"],
    [["dogs"], "all"],
  ])("parseFilterChoice(%j) is %s", (value, expected) => {
    expect(parseFilterChoice(value, list)).toBe(expected);
  });

  it("selects photos by a key of the list", () => {
    const cat = {
      ...photos[0],
      filters: ["cats"],
      published: true,
      bestPhoto: true,
    } as PortfolioPhotoDocument;
    expect(ids(publishedPhotos([cat], "cats"))).toEqual([cat.id]);
    expect(ids(bestPhotos([cat]))).toEqual([cat.id]);
  });
});
