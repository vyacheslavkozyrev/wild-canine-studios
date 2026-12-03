import { describe, expect, it } from "vitest";
import { validateSignature } from "../../src/schemas/signature";

const adult = { fullName: "  Ann Lee  ", consent: true, textVersion: "1.0" };
const client = { ...adult, rulesAccepted: true };

describe("F-04 signature schema", () => {
  it("F-04 AC-041 accepts a client signature and trims the name", () => {
    expect(validateSignature(client, "client")).toEqual({
      ok: true,
      value: { ...client, fullName: "Ann Lee" },
    });
  });

  it("F-04 AC-041 accepts another adult's signature without the session rules", () => {
    expect(validateSignature(adult, "other_adult").ok).toBe(true);
  });

  it.each([
    ["client", { fullName: undefined }, "fullName", "required"],
    ["client", { fullName: "   " }, "fullName", "required"],
    ["client", { fullName: " A " }, "fullName", "invalid_text"],
    ["client", { fullName: "A".repeat(101) }, "fullName", "too_long"],
    ["client", { consent: false }, "consent", "consent_required"],
    ["client", { consent: "yes" }, "consent", "consent_required"],
    ["client", { textVersion: "" }, "textVersion", "required"],
    ["client", { rulesAccepted: false }, "rulesAccepted", "rules_not_accepted"],
    [
      "parent_or_guardian",
      { rulesAccepted: undefined },
      "rulesAccepted",
      "rules_not_accepted",
    ],
    ["other_adult", { consent: undefined }, "consent", "consent_required"],
  ] as const)(
    "F-04 AC-041 %s with %j fails at %s: %s",
    (role, change, key, code) => {
      const result = validateSignature({ ...client, ...change }, role);
      expect(result).toEqual({ ok: false, error: { code, path: [key] } });
    },
  );

  it("F-04 AC-041 accepts names of exactly 2 and 100 characters", () => {
    for (const fullName of ["Al", "A".repeat(100)]) {
      expect(validateSignature({ ...client, fullName }, "client").ok).toBe(
        true,
      );
    }
  });
});
