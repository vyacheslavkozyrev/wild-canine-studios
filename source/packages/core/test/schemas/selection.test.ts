import { describe, expect, it } from "vitest";
import { validateSelection } from "../../src/schemas/selection";

const gallery = ["p1", "p2", "p3", "p4"];

describe("F-04 photo selection schema", () => {
  it.each([
    [["p1", "p2", "p3"], 3],
    [["p4", "p1", "p2", "p3"], 3],
    [["p1", "p2", "p3", "p4"], 5],
  ])("F-04 AC-043 accepts %j for a service of %i photos", (photoIds, count) => {
    expect(validateSelection({ photoIds }, gallery, count)).toEqual({
      ok: true,
      value: { photoIds },
    });
  });

  it.each([
    [["p1", "p2"], 3, "invalid_count", []],
    [["p1", "p2", "p3"], 5, "invalid_count", []],
    [["p1", "p9", "p3"], 3, "photo_not_in_gallery", [1]],
    [["p1", "p2", "p1"], 3, "photo_id_duplicate", [2]],
    [["p1", 2, "p3"], 3, "invalid_input", [1]],
    ["p1", 3, "invalid_input", []],
  ])(
    "F-04 AC-043 rejects %j for a service of %i photos: %s",
    (photoIds, count, code, at) => {
      expect(validateSelection({ photoIds }, gallery, count)).toEqual({
        ok: false,
        error: { code, path: ["photoIds", ...at] },
      });
    },
  );
});
