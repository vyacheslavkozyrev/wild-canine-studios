import { describe, expect, it } from "vitest";
import * as core from "../src/index";

describe("@wcs/core", () => {
  it("F-01 AC-015 loads the core module", () => {
    expect(core).toBeTypeOf("object");
  });
});
