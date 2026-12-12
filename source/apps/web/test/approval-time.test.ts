import { describe, expect, it } from "vitest";
import {
  agreedInstant,
  approvalDefaults,
  deadlineAfter,
  isBeforeToday,
} from "../site/approval-time";

describe("F-16 AC-007 the agreed time on the Chicago clock", () => {
  it.each([
    ["morning", "09:00"],
    ["midday", "12:00"],
    ["afternoon", "15:00"],
    ["golden_hour", "17:00"],
  ] as const)("F-16 AC-007 prefills %s as %s", (band, time) => {
    expect(approvalDefaults({ date: "2027-01-10", band })).toEqual({
      date: "2027-01-10",
      time,
    });
  });

  it.each([
    ["2027-01-10", "09:00", "2027-01-10T15:00:00.000Z"],
    ["2027-03-13", "09:00", "2027-03-13T15:00:00.000Z"],
    ["2027-03-15", "09:00", "2027-03-15T14:00:00.000Z"],
    ["2027-11-06", "09:00", "2027-11-06T14:00:00.000Z"],
    ["2027-11-08", "09:00", "2027-11-08T15:00:00.000Z"],
    ["2027-03-14", "02:30", "2027-03-14T08:30:00.000Z"],
    ["2027-11-07", "01:30", "2027-11-07T06:30:00.000Z"],
  ])(
    "F-16 AC-007 converts %s %s to %s across the daylight-saving changes",
    (date, time, instant) => {
      expect(agreedInstant(date, time)).toBe(instant);
    },
  );

  it.each([
    ["", "09:00"],
    ["2027-01-10", ""],
    ["2027-13-40", "09:00"],
    ["2027-01-10", "25:00"],
  ])("F-16 AC-007 gives nothing for %j %j", (date, time) => {
    expect(agreedInstant(date, time)).toBeUndefined();
  });

  it("F-16 AC-007 counts the deadline in hours from the read", () => {
    expect(deadlineAfter("2026-12-11T22:30:00.000Z", 48)).toBe(
      "2026-12-13T22:30:00.000Z",
    );
  });

  it("F-16 AC-010 tells a date before today at the studio", () => {
    const now = new Date("2026-12-11T03:00:00.000Z"); // Dec 10, 9 PM Chicago
    expect(isBeforeToday("2026-12-09", now)).toBe(true);
    expect(isBeforeToday("2026-12-10", now)).toBe(false);
    expect(isBeforeToday("", now)).toBe(false);
  });
});
