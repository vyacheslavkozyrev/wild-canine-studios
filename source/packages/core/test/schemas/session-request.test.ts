import { describe, expect, it } from "vitest";
import { validateSessionRequest } from "../../src/schemas/session-request";

const now = new Date("2026-12-03T18:00:00Z");
const client = {
  name: "Ann Lee",
  email: "ann@x.com",
  phone: "+1 (847) 555-0100",
};
const rex = { name: "Rex", breed: "Beagle", age: "3 years" };
const choices = [{ date: "2026-12-10", band: "morning" }];
const base = {
  serviceId: "standard",
  client,
  location: "12 Elm St, Buffalo Grove",
  pets: [rex],
  preferredChoices: choices,
  language: "es",
  adultConfirmed: true,
  rulesAccepted: true,
  rulesTextVersion: "1",
  release: {
    choice: "pet_only",
    partnerSharing: { share: false },
    releaseTextVersion: "1",
  },
  signature: { fullName: "Ann Lee", consent: true },
  childrenFirstNames: [],
  otherAdults: [],
};
const slot = { holidayDateId: "h1", startTime: "09:20" };
const noChoices = { ...base, preferredChoices: undefined };
const x = (n: number) => "x".repeat(n);

const fail = (code: string, path: (string | number)[]) => ({
  ok: false,
  error: { code, path },
});
const run = (o: object) => validateSessionRequest({ ...base, ...o }, now);

describe("F-14 session request schema", () => {
  it("F-14 AC-005 accepts a request with date choices", () => {
    expect(validateSessionRequest(base, now)).toMatchObject({
      ok: true,
      value: { preferredChoices: choices },
    });
  });

  it("F-14 AC-009 accepts one holiday slot and no choices", () => {
    expect(
      validateSessionRequest({ ...noChoices, holidaySlot: slot }, now),
    ).toMatchObject({ ok: true, value: { holidaySlot: slot } });
  });

  it.each([
    ["neither", noChoices, "date_choice_required", ["preferredChoices"]],
    [
      "both",
      { ...base, holidaySlot: slot },
      "date_choice_conflict",
      ["preferredChoices"],
    ],
    [
      "bad slot time",
      { ...noChoices, holidaySlot: { ...slot, startTime: "9am" } },
      "invalid_time",
      ["holidaySlot", "startTime"],
    ],
  ])("F-14 AC-009 refuses %s", (_n, input, code, path) => {
    expect(validateSessionRequest(input, now)).toEqual(fail(code, path));
  });

  it.each([
    ["none", [], "date_choice_required", ["preferredChoices"]],
    [
      "past date",
      [{ date: "2026-12-02", band: "morning" }],
      "time_in_past",
      ["preferredChoices", 0, "date"],
    ],
    [
      "unknown band",
      [{ date: "2026-12-10", band: "night" }],
      "invalid_input",
      ["preferredChoices", 0, "band"],
    ],
  ])("F-14 AC-005 refuses choices: %s", (_n, value, code, path) => {
    expect(run({ preferredChoices: value })).toEqual(fail(code, path));
  });

  it.each([
    ["missing name", { name: " " }, "required", ["client", "name"]],
    ["long name", { name: x(101) }, "too_long", ["client", "name"]],
    ["100 char name ok", { name: x(100) }, null, []],
    ["bad email", { email: "ann" }, "invalid_email", ["client", "email"]],
    ["missing email", { email: undefined }, "required", ["client", "email"]],
    ["short phone", { phone: "12345 6" }, "invalid_phone", ["client", "phone"]],
    [
      "21 digits",
      { phone: "1".repeat(21) },
      "invalid_phone",
      ["client", "phone"],
    ],
    [
      "letters in phone",
      { phone: "847-555-CALL1" },
      "invalid_phone",
      ["client", "phone"],
    ],
    ["7 digits ok", { phone: "555.0100 1" }, null, []],
    ["20 digits ok", { phone: "+" + "1".repeat(20) }, null, []],
  ])("F-14 AC-012 client %s", (_n, o, code, path) => {
    const result = run({ client: { ...client, ...o } });
    if (code === null) expect(result.ok).toBe(true);
    else expect(result).toEqual(fail(code, path));
  });

  it.each([
    ["empty", "", "required"],
    ["201 chars", x(201), "too_long"],
  ])("F-14 AC-011 refuses a %s location", (_n, location, code) => {
    expect(run({ location })).toEqual(fail(code, ["location"]));
  });

  it("F-14 AC-011 accepts a 200 character location, trimmed", () => {
    expect(run({ location: ` ${x(200)} ` })).toMatchObject({
      ok: true,
      value: { location: x(200) },
    });
  });

  it.each([
    ["none", [], "invalid_count", ["pets"]],
    ["six", Array(6).fill(rex), "invalid_count", ["pets"]],
    ["no name", [{ ...rex, name: "" }], "required", ["pets", 0, "name"]],
    [
      "long breed",
      [{ ...rex, breed: x(61) }],
      "too_long",
      ["pets", 0, "breed"],
    ],
    ["long age", [{ ...rex, age: x(41) }], "too_long", ["pets", 0, "age"]],
    ["no age", [{ name: "R", breed: "B" }], "required", ["pets", 0, "age"]],
  ])("F-14 AC-013 refuses pets: %s", (_n, pets, code, path) => {
    expect(run({ pets })).toEqual(fail(code, path));
  });

  it("F-14 AC-013 accepts five pets and the field limits", () => {
    const pets = Array(5).fill({
      name: x(60),
      breed: x(60),
      age: x(40),
    });
    expect(run({ pets }).ok).toBe(true);
  });

  it.each(["concerns", "notes"])(
    "F-14 AC-014 %s are optional and at most 1000 characters",
    (field) => {
      expect(run({}).ok).toBe(true);
      expect(run({ [field]: x(1000) }).ok).toBe(true);
      expect(run({ [field]: "" })).toMatchObject({
        ok: true,
        value: { [field]: undefined },
      });
      expect(run({ [field]: x(1001) })).toEqual(fail("too_long", [field]));
    },
  );

  it.each([
    ["missing", undefined],
    ["false", false],
    ["a string", "true"],
  ])("F-14 AC-015 refuses the 18+ confirmation %s", (_n, adultConfirmed) => {
    expect(run({ adultConfirmed })).toEqual(
      fail("age_not_confirmed", ["adultConfirmed"]),
    );
  });

  it.each(["fr", "", undefined, "EN"])(
    "F-14 AC-016 refuses language %j",
    (language) => {
      expect(run({ language })).toEqual(fail("invalid_language", ["language"]));
    },
  );

  it.each(["en", "es"])("F-14 AC-016 accepts language %s", (language) => {
    expect(run({ language }).ok).toBe(true);
  });

  it.each([undefined, "", "   "])(
    "F-14 AC-018 an empty referral code %j means no referral",
    (referralCode) => {
      expect(run({ referralCode })).toMatchObject({
        ok: true,
        value: { referralCode: undefined },
      });
    },
  );

  it("F-14 AC-018 normalises a valid referral code", () => {
    expect(run({ referralCode: " groomer-10 " })).toMatchObject({
      ok: true,
      value: { referralCode: "GROOMER-10" },
    });
  });

  it.each(["x", "bad code!", 5])(
    "F-14 AC-018 refuses referral code %j with the field path",
    (referralCode) => {
      expect(run({ referralCode })).toEqual(
        fail("referral_code_invalid", ["referralCode"]),
      );
    },
  );

  it("F-14 AC-011 refuses unknown fields, including client-sent terms", () => {
    expect(run({ terms: { depositCents: 1 } })).toMatchObject({
      error: { code: "unknown_field" },
    });
    expect(run({ pets: [{ ...rex, extra: 1 }] })).toMatchObject({
      error: { code: "unknown_field" },
    });
  });

  it("F-14 AC-012 an error never carries the submitted value", () => {
    const result = run({ client: { ...client, email: "secret-person" } });
    expect(JSON.stringify(result)).not.toContain("secret-person");
  });

  it("F-14 AC-005 refuses a non-object", () => {
    expect(validateSessionRequest(null, now).ok).toBe(false);
  });
});
