import { describe, expect, it } from "vitest";
import { validatePolicyFrontMatter } from "../src/index";

const front = {
  title: "Booking policies",
  version: "v0.1",
  status: "draft",
  updated: "2026-12-04",
};

describe("F-06 policy front matter schema", () => {
  it.each([
    [{}],
    [{ version: "v1" }],
    [{ version: "v1.2.3" }],
    [{ version: "v10.0" }],
    [{ status: "reviewed" }],
    [{ updated: "2028-02-29" }],
  ])("F-06 AC-023 accepts valid front matter with %j", (change) => {
    const input = { ...front, ...change };
    expect(validatePolicyFrontMatter(input)).toEqual({
      ok: true,
      value: input,
    });
  });

  it("F-06 AC-023 trims the title", () => {
    const result = validatePolicyFrontMatter({ ...front, title: "  Terms " });
    expect(result).toEqual({ ok: true, value: { ...front, title: "Terms" } });
  });

  it.each([
    ["title", "required"],
    ["version", "required"],
    ["status", "required"],
    ["updated", "required"],
  ] as const)("F-06 AC-023 a missing %s fails naming it", (field, code) => {
    const input = Object.fromEntries(
      Object.entries(front).filter(([key]) => key !== field),
    );
    expect(validatePolicyFrontMatter(input)).toEqual({
      ok: false,
      error: { code, path: [field] },
    });
  });

  it.each([
    [{ title: "   " }, "title", "required"],
    [{ title: 3 }, "title", "required"],
    [{ version: "0.1" }, "version", "invalid_version"],
    [{ version: "v" }, "version", "invalid_version"],
    [{ version: "v0." }, "version", "invalid_version"],
    [{ version: "V0.1" }, "version", "invalid_version"],
    [{ version: "v0.1-draft" }, "version", "invalid_version"],
    [{ status: "final" }, "status", "invalid_status"],
    [{ status: "Draft" }, "status", "invalid_status"],
    [{ updated: "2026-13-01" }, "updated", "invalid_date"],
    [{ updated: "2026-02-30" }, "updated", "invalid_date"],
    [{ updated: "2027-02-29" }, "updated", "invalid_date"],
    [{ updated: "4 Dec 2026" }, "updated", "invalid_date"],
    [{ updated: "2026-12-04T00:00:00Z" }, "updated", "invalid_date"],
  ] as const)("F-06 AC-023 %j fails at %s: %s", (change, field, code) => {
    expect(validatePolicyFrontMatter({ ...front, ...change })).toEqual({
      ok: false,
      error: { code, path: [field] },
    });
  });

  it("F-06 AC-023 rejects input that is not an object", () => {
    expect(validatePolicyFrontMatter("title: x")).toEqual({
      ok: false,
      error: { code: "invalid_input", path: [] },
    });
  });
});
