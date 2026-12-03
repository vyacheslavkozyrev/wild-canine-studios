import { describe, expect, it } from "vitest";
import {
  addDays,
  endOfStudioDay,
  endOfStudioDayAfter,
  studioDateOf,
  studioInstant,
} from "../src/calendar";

const at = (iso: string) => new Date(iso);

describe("studioDateOf", () => {
  it.each([
    // 23:30 CST is already the next day in UTC.
    ["2026-01-16T05:30:00.000Z", "2026-01-15"],
    ["2026-01-16T06:00:00.000Z", "2026-01-16"],
    // 23:30 CDT.
    ["2026-07-05T04:30:00.000Z", "2026-07-04"],
    ["2026-07-05T05:00:00.000Z", "2026-07-05"],
  ])("F-04 AC-027 %s falls on %s in Chicago", (iso, expected) => {
    expect(studioDateOf(at(iso))).toEqual({ ok: true, value: expected });
  });

  it.each([["not a time"], ["+010000-01-01T00:00:00.000Z"]])(
    "F-04 AC-027 rejects the time %j",
    (iso) => {
      expect(studioDateOf(at(iso), ["publishedAt"])).toEqual({
        ok: false,
        error: { code: "invalid_time", path: ["publishedAt"] },
      });
    },
  );
});

describe("addDays", () => {
  it.each([
    ["2026-01-01", 0, "2026-01-01"],
    ["2026-01-31", 1, "2026-02-01"],
    ["2028-02-28", 1, "2028-02-29"],
    ["2026-12-31", 365, "2027-12-31"],
    ["2026-01-07", 60, "2026-03-08"],
  ])("F-04 AC-027 %s + %i days is %s", (date, days, expected) => {
    expect(addDays(date, days)).toEqual({ ok: true, value: expected });
  });

  it.each([["2026-02-30"], ["2026-1-01"], [""], ["2026-13-01"]])(
    "F-04 AC-027 rejects the date %j",
    (date) => {
      expect(addDays(date, 1)).toEqual({
        ok: false,
        error: { code: "invalid_date" },
      });
    },
  );

  it.each([
    ["2026-01-01", -1],
    ["2026-01-01", 1.5],
    ["2026-01-01", Number.NaN],
    ["2026-01-01", Number.MAX_SAFE_INTEGER],
    ["9999-12-31", 1],
  ])("F-04 AC-027 rejects %s + %s days", (date, days) => {
    expect(addDays(date, days, { days: ["galleryDays"] })).toEqual({
      ok: false,
      error: { code: "invalid_days", path: ["galleryDays"] },
    });
  });
});

describe("endOfStudioDay", () => {
  it.each([
    ["2026-01-15", "2026-01-16T05:59:59.999Z"], // CST, UTC-6
    ["2026-07-04", "2026-07-05T04:59:59.999Z"], // CDT, UTC-5
    ["2026-03-07", "2026-03-08T05:59:59.999Z"], // day before DST starts
    ["2026-03-08", "2026-03-09T04:59:59.999Z"], // DST starts at 2 a.m.
    ["2026-10-31", "2026-11-01T04:59:59.999Z"], // day before DST ends
    ["2026-11-01", "2026-11-02T05:59:59.999Z"], // DST ends at 2 a.m.
  ])("F-04 AC-027 the end of %s in Chicago is %s", (date, expected) => {
    const result = endOfStudioDay(date);
    expect(result.ok && result.value.toISOString()).toBe(expected);
  });

  it("F-04 AC-027 rejects an invalid date", () => {
    expect(endOfStudioDay("2026-02-29")).toEqual({
      ok: false,
      error: { code: "invalid_date" },
    });
  });
});

describe("endOfStudioDayAfter", () => {
  it.each([
    // Published in winter, closes after DST starts (2026-03-08).
    ["2026-01-20T15:00:00.000Z", 60, "2026-03-22T04:59:59.999Z"],
    // Published late evening in Chicago, already the next day in UTC.
    ["2026-01-21T05:30:00.000Z", 60, "2026-03-22T04:59:59.999Z"],
    // Published in summer, closes after DST ends (2026-11-01).
    ["2026-09-15T17:00:00.000Z", 60, "2026-11-15T05:59:59.999Z"],
    // Lands on the DST change days themselves.
    ["2026-01-07T18:00:00.000Z", 60, "2026-03-09T04:59:59.999Z"],
    ["2026-09-02T18:00:00.000Z", 60, "2026-11-02T05:59:59.999Z"],
    // The storage period: 365 days after publishing.
    ["2026-01-20T15:00:00.000Z", 365, "2027-01-21T05:59:59.999Z"],
    ["2026-07-01T15:00:00.000Z", 365, "2027-07-02T04:59:59.999Z"],
    ["2026-07-01T15:00:00.000Z", 0, "2026-07-02T04:59:59.999Z"],
  ])(
    "F-04 AC-027 published at %s, the end of the day %i days later is %s",
    (iso, days, expected) => {
      const result = endOfStudioDayAfter(at(iso), days);
      expect(result.ok && result.value.toISOString()).toBe(expected);
    },
  );

  it("F-04 AC-027 rejects an invalid time with its path", () => {
    expect(
      endOfStudioDayAfter(at(""), 60, { instant: ["publishedAt"] }),
    ).toEqual({
      ok: false,
      error: { code: "invalid_time", path: ["publishedAt"] },
    });
  });

  it("F-04 AC-027 rejects a negative number of days with its path", () => {
    expect(
      endOfStudioDayAfter(at("2026-01-20T15:00:00.000Z"), -1, {
        days: ["days"],
      }),
    ).toEqual({
      ok: false,
      error: { code: "invalid_days", path: ["days"] },
    });
  });
});

describe("studioInstant", () => {
  it.each([
    ["2026-03-07", "10:00", "2026-03-07T16:00:00.000Z"],
    ["2026-03-08", "10:00", "2026-03-08T15:00:00.000Z"],
    ["2026-11-01", "00:00", "2026-11-01T05:00:00.000Z"],
    ["2026-11-01", "23:59", "2026-11-02T05:59:00.000Z"],
    ["2026-03-08", "01:59", "2026-03-08T07:59:00.000Z"],
    ["2026-03-08", "02:30", "2026-03-08T08:30:00.000Z"],
    ["2026-03-08", "03:00", "2026-03-08T08:00:00.000Z"],
    ["2026-11-01", "01:30", "2026-11-01T06:30:00.000Z"],
    ["2026-11-01", "02:00", "2026-11-01T08:00:00.000Z"],
  ])("F-04 AC-019 %s %s in Chicago is %s", (date, time, iso) => {
    expect(studioInstant(date, time)).toEqual({ ok: true, value: at(iso) });
  });

  it.each([
    ["2026-02-29", "10:00", "invalid_date", ["d"]],
    ["2026-03-01", "9:00", "invalid_time", ["t"]],
    ["2026-03-01", "12:60", "invalid_time", ["t"]],
  ])("F-04 AC-019 rejects %s %s", (date, time, code, path) => {
    const result = studioInstant(date, time, { date: ["d"], time: ["t"] });
    expect(result).toEqual({ ok: false, error: { code, path } });
  });
});
