import { describe, expect, it } from "vitest";
import { validateSessionRequest } from "../src/schemas/session-request";

const now = new Date("2026-12-03T18:00:00Z");
const base = {
  serviceId: "standard",
  client: { name: "Ann Lee", email: "ann@x.com", phone: "+1 (847) 555-0100" },
  location: "12 Elm St, Buffalo Grove",
  pets: [{ name: "Rex", breed: "Beagle", age: "3 years" }],
  preferredChoices: [{ date: "2026-12-10", band: "morning" }],
  language: "en",
  adultConfirmed: true,
  rulesAccepted: true,
  rulesTextVersion: "1",
  release: {
    choice: "pet_only",
    partnerSharing: { share: false },
    releaseTextVersion: "2",
  },
  signature: { fullName: "Ann Lee", consent: true },
  childrenFirstNames: [],
  otherAdults: [],
};
const without = (key: string): object =>
  Object.fromEntries(Object.entries(base).filter(([name]) => name !== key));
const fail = (code: string, path: (string | number)[]) => ({
  ok: false,
  error: { code, path },
});
const run = (o: object) => validateSessionRequest({ ...base, ...o }, now);
const adult = (name: string, email: string) => ({ name, email });

describe("F-15 session request release section", () => {
  it("F-15 AC-012 accepts a request with the full section", () => {
    expect(validateSessionRequest(base, now)).toMatchObject({
      ok: true,
      value: { rulesAccepted: true, release: { choice: "pet_only" } },
    });
  });

  it.each(["rulesAccepted", "release", "signature", "childrenFirstNames"])(
    "F-15 AC-012 refuses a request without %s",
    (key) => {
      expect(validateSessionRequest(without(key), now).ok).toBe(false);
    },
  );

  it.each([
    ["missing", without("rulesAccepted")],
    ["false", { ...base, rulesAccepted: false }],
  ])("F-15 AC-003 refuses rules %s", (_n, input) => {
    expect(validateSessionRequest(input, now)).toEqual(
      fail("rules_not_accepted", ["rulesAccepted"]),
    );
  });

  it.each([
    ["no choice", { partnerSharing: { share: false } }],
    ["unknown choice", { choice: "all", partnerSharing: { share: false } }],
  ])("F-15 AC-005 refuses %s", (_n, rel) => {
    expect(run({ release: { releaseTextVersion: "2", ...rel } })).toEqual(
      fail("release_choice_required", ["release", "choice"]),
    );
  });

  it.each(["private", "pet_only", "portfolio_only", "full_promotion"])(
    "F-15 AC-005 accepts %s",
    (choice) => {
      expect(
        run({
          release: { ...base.release, choice },
        }).ok,
      ).toBe(true);
    },
  );

  it.each([
    [
      "name required",
      { share: true },
      "partner_name_required",
      ["release", "partnerSharing", "partnerName"],
    ],
    [
      "blank name",
      { share: true, partnerName: "  " },
      "partner_name_required",
      ["release", "partnerSharing", "partnerName"],
    ],
    [
      "name too long",
      { share: true, partnerName: "x".repeat(201) },
      "invalid_text",
      ["release", "partnerSharing", "partnerName"],
    ],
    [
      "name without the tick",
      { share: false, partnerName: "Shelter" },
      "partner_name_not_allowed",
      ["release", "partnerSharing", "partnerName"],
    ],
  ])("F-15 AC-006 refuses partner sharing: %s", (_n, sharing, code, path) => {
    expect(
      run({ release: { ...base.release, partnerSharing: sharing } }),
    ).toEqual(fail(code, path));
  });

  it("F-15 AC-006 accepts a partner name of 200 characters", () => {
    expect(
      run({
        release: {
          ...base.release,
          partnerSharing: { share: true, partnerName: "x".repeat(200) },
        },
      }).ok,
    ).toBe(true);
  });

  it.each([
    ["missing consent", { fullName: "Ann Lee" }, "consent_required", "consent"],
    [
      "consent false",
      { fullName: "Ann Lee", consent: false },
      "consent_required",
      "consent",
    ],
    ["missing name", { consent: true }, "required", "fullName"],
    [
      "one-letter name",
      { fullName: "A", consent: true },
      "invalid_text",
      "fullName",
    ],
    [
      "name over 100",
      { fullName: "x".repeat(101), consent: true },
      "too_long",
      "fullName",
    ],
  ])("F-15 AC-009 refuses a signature with %s", (_n, sig, code, field) => {
    expect(run({ signature: sig })).toEqual(fail(code, ["signature", field]));
  });

  it("F-15 AC-009 trims the typed name and accepts 2 characters", () => {
    expect(
      run({ signature: { fullName: "  Al  ", consent: true } }),
    ).toMatchObject({ ok: true, value: { signature: { fullName: "Al" } } });
  });

  it.each([
    ["five names", ["A", "B", "C", "D", "E"], true],
    ["six names", ["A", "B", "C", "D", "E", "F"], false],
    ["empty name", [""], false],
    ["name over 60", ["x".repeat(61)], false],
  ])("F-15 AC-010 children: %s", (_n, names, accepted) => {
    expect(run({ childrenFirstNames: names }).ok).toBe(accepted);
  });

  it("F-15 AC-013 accepts up to five other adults", () => {
    const adults = [1, 2, 3, 4, 5].map((n) => adult(`P${n}`, `p${n}@x.com`));
    expect(run({ otherAdults: adults }).ok).toBe(true);
  });

  it.each([
    [
      "six adults",
      [1, 2, 3, 4, 5, 6].map((n) => adult(`P${n}`, `p${n}@x.com`)),
      "invalid_count",
      ["otherAdults"],
    ],
    [
      "missing name",
      [adult("", "p@x.com")],
      "required",
      ["otherAdults", 0, "name"],
    ],
    [
      "bad email",
      [adult("Pat", "pat")],
      "invalid_email",
      ["otherAdults", 0, "email"],
    ],
    [
      "the client's email in other case",
      [adult("Pat", "ANN@X.com")],
      "duplicate_email",
      ["otherAdults", 0, "email"],
    ],
    [
      "a repeated email",
      [adult("Pat", "pat@x.com"), adult("Sam", " Pat@X.com ")],
      "duplicate_email",
      ["otherAdults", 1, "email"],
    ],
  ])("F-15 AC-013 refuses %s", (_n, adults, code, path) => {
    expect(run({ otherAdults: adults })).toEqual(fail(code, path));
  });

  it.each([
    ["request", { extra: 1 }, "unknown_field"],
    [
      "release",
      { release: { ...base.release, role: "client" } },
      "unknown_field",
    ],
    [
      "signature",
      { signature: { ...base.signature, role: "client" } },
      "unknown_field",
    ],
    [
      "other adult",
      { otherAdults: [{ ...adult("Pat", "pat@x.com"), role: "x" }] },
      "unknown_field",
    ],
  ])("F-15 AC-042 refuses an unknown field in the %s", (_n, o, code) => {
    const result = run(o);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe(code);
  });
});
