import { describe, expect, it } from "vitest";
import * as server from "../src/index";

describe("@wcs/server", () => {
  it("F-01 AC-015 loads the server module", () => {
    expect(server).toBeTypeOf("object");
  });
});
