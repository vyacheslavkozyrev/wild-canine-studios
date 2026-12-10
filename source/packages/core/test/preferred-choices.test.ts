import { describe, expect, it } from "vitest";
import { TIME_BANDS, validatePreferredChoices } from "../src/preferred-choices";

const at = (iso: string) => new Date(iso);
const c = (date: string, band = "morning") => ({ date, band });
const fail = (code: string, path: (string | number)[]) => ({
  ok: false,
  error: { code, path },
});

describe("validatePreferredChoices", () => {
  const now = at("2026-06-10T15:00:00.000Z"); // 10:00 CDT, 10 June

  it("F-14 AC-005 lists the four bands", () => {
    expect(TIME_BANDS).toEqual([
      "morning",
      "midday",
      "afternoon",
      "golden_hour",
    ]);
  });

  it.each([
    [[c("2026-06-10")]],
    [[c("2026-06-11", "golden_hour"), c("2026-06-11", "midday")]],
    [[c("2026-06-11"), c("2026-06-12"), c("2026-06-13", "afternoon")]],
    [[c("2026-12-07")]],
  ])("F-14 AC-005 accepts %j", (choices) => {
    expect(validatePreferredChoices(choices, now)).toEqual({
      ok: true,
      value: choices,
    });
  });

  it.each([
    ["none", [], "date_choice_required", ["preferredChoices"]],
    [
      "four",
      [c("2026-06-11"), c("2026-06-12"), c("2026-06-13"), c("2026-06-14")],
      "invalid_count",
      ["preferredChoices"],
    ],
    [
      "a repeated date and band",
      [c("2026-06-11"), c("2026-06-11")],
      "invalid_input",
      ["preferredChoices", 1],
    ],
    [
      "a past date",
      [c("2026-06-09")],
      "time_in_past",
      ["preferredChoices", 0, "date"],
    ],
    [
      "a date past 180 days",
      [c("2026-12-08")],
      "too_large",
      ["preferredChoices", 0, "date"],
    ],
    [
      "a malformed date",
      [c("2026-6-11")],
      "invalid_date",
      ["preferredChoices", 0, "date"],
    ],
    [
      "a date that does not exist",
      [c("2026-02-30")],
      "invalid_date",
      ["preferredChoices", 0, "date"],
    ],
    [
      "an unknown band",
      [c("2026-06-11"), c("2026-06-12", "night")],
      "invalid_input",
      ["preferredChoices", 1, "band"],
    ],
    [
      "a choice that is not an object",
      [null],
      "invalid_input",
      ["preferredChoices", 0],
    ],
    [
      "a value that is not a list",
      "2026-06-11",
      "invalid_input",
      ["preferredChoices"],
    ],
  ])("F-14 AC-005 refuses %s", (_name, choices, code, path) => {
    expect(validatePreferredChoices(choices, now)).toEqual(fail(code, path));
  });

  it("F-14 AC-005 never puts the value in the error", () => {
    const result = validatePreferredChoices([c("2026-06-09")], now);
    expect(JSON.stringify(result)).not.toContain("2026-06-09");
  });

  it("F-14 AC-005 uses a given path", () => {
    expect(validatePreferredChoices([], now, ["x"])).toEqual(
      fail("date_choice_required", ["x"]),
    );
  });
});

describe("validatePreferredChoices in Chicago time", () => {
  it.each([
    // 23:30 CDT on 10 June is already 11 June in UTC: today is still 10 June.
    ["2026-06-11T04:30:00.000Z", "2026-06-10", true],
    ["2026-06-11T04:30:00.000Z", "2026-06-09", false],
    // 00:30 CDT on 11 June: 10 June is past.
    ["2026-06-11T05:30:00.000Z", "2026-06-10", false],
    ["2026-06-11T05:30:00.000Z", "2026-06-11", true],
  ])("F-14 AC-006 at %s the date %s is accepted: %s", (iso, date, accepted) => {
    expect(validatePreferredChoices([c(date)], at(iso)).ok).toBe(accepted);
  });

  it.each([
    // Spring forward 2027-03-14: 180 days after 2026-09-15 is 2027-03-14.
    ["2026-09-15T12:00:00.000Z", "2027-03-14", true],
    ["2026-09-15T12:00:00.000Z", "2027-03-15", false],
    // Fall back 2026-11-01: 180 days after 2026-05-05 is 2026-11-01.
    ["2026-05-05T12:00:00.000Z", "2026-11-01", true],
    ["2026-05-05T12:00:00.000Z", "2026-11-02", false],
    // 23:30 CDT on 5 May: today is still 5 May, so the last day is 1 November.
    ["2026-05-06T04:30:00.000Z", "2026-11-01", true],
    ["2026-05-06T04:30:00.000Z", "2026-11-02", false],
    ["2026-05-06T05:30:00.000Z", "2026-11-02", true],
  ])(
    "F-14 AC-006 from %s the date %s is accepted: %s",
    (iso, date, accepted) => {
      expect(validatePreferredChoices([c(date)], at(iso)).ok).toBe(accepted);
    },
  );

  it("F-14 AC-006 refuses a time that is not valid", () => {
    expect(validatePreferredChoices([c("2026-06-11")], at("nope"))).toEqual(
      fail("invalid_time", ["preferredChoices"]),
    );
  });
});
