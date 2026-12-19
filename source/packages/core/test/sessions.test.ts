import { describe, expect, it } from "vitest";
import { BOOKING_STATUSES } from "../src/booking-state";
import {
  groupByStudioDay,
  isSession,
  neighbourMonths,
  sessionMonth,
  sessionsOfMonth,
} from "../src/sessions";
import type { BookingStatus } from "../src/entities";

const t = (iso: string) => new Date(iso);
const b = (status: BookingStatus, agreedTime?: Date) => ({
  status,
  ...(agreedTime && { agreedTime }),
});

describe("isSession", () => {
  it("F-34 AC-001 a confirmed booking with a time is a session", () => {
    expect(isSession(b("confirmed", t("2027-03-05T18:00:00Z")))).toBe(true);
  });
  it("F-34 AC-002 an awaiting_deposit booking with a time is a session", () => {
    expect(isSession(b("awaiting_deposit", t("2027-03-05T18:00:00Z")))).toBe(
      true,
    );
  });
  it.each(
    BOOKING_STATUSES.filter(
      (s) => s !== "confirmed" && s !== "awaiting_deposit",
    ),
  )("F-34 AC-003 %s is not a session", (status) => {
    expect(isSession(b(status, t("2027-03-05T18:00:00Z")))).toBe(false);
  });
  it("F-34 AC-004 a booking with no agreed time is left out", () => {
    expect(isSession(b("confirmed"))).toBe(false);
    expect(isSession(b("awaiting_deposit"))).toBe(false);
  });
  it("F-34 AC-005 a holiday mini booking is a session at its start", () => {
    const start = t("2027-03-06T15:00:00Z");
    expect(sessionsOfMonth([b("confirmed", start)], "2027-03")).toHaveLength(1);
  });
});

describe("sessionMonth", () => {
  const now = t("2027-01-01T06:00:00Z"); // 00:00 CST, 1 January
  it("F-34 AC-012 no value is the current Chicago month, first moment included", () => {
    expect(sessionMonth(undefined, now)).toBe("2027-01");
    expect(sessionMonth(undefined, t("2027-01-01T05:59:59Z"))).toBe("2026-12");
  });
  it("F-34 AC-013 a valid month is kept", () => {
    expect(sessionMonth("2027-03", now)).toBe("2027-03");
  });
  it.each([
    "2027-13",
    "abc",
    "2019-12",
    "2100-01",
    "2027-00",
    "2027-3",
    "",
    5,
    null,
  ])("F-34 AC-013 %s is the current month", (value) => {
    expect(sessionMonth(value, now)).toBe("2027-01");
  });
});

describe("neighbourMonths", () => {
  it.each([
    ["2027-03", "2027-02", "2027-04"],
    ["2027-12", "2027-11", "2028-01"],
    ["2027-01", "2026-12", "2027-02"],
  ])("F-34 AC-014 %s", (month, previous, next) => {
    expect(neighbourMonths(month)).toEqual({ previous, next });
  });
});

describe("sessionsOfMonth", () => {
  const pick = (month: string, times: string[]) =>
    sessionsOfMonth(
      times.map((x) => b("confirmed", t(x))),
      month,
    ).map((s) => s.agreedTime.toISOString());
  it("F-34 AC-007 the first moment is in and the minute after the last is out (CST)", () => {
    expect(
      pick("2027-01", [
        "2026-12-31T23:59:00-06:00",
        "2027-01-01T00:00:00-06:00",
        "2027-01-31T23:59:00-06:00",
        "2027-02-01T00:00:00-06:00",
      ]),
    ).toEqual(["2027-01-01T06:00:00.000Z", "2027-02-01T05:59:00.000Z"]);
  });
  it("F-34 AC-007 holds across the spring change (March 2027, 14 March)", () => {
    expect(
      pick("2027-03", [
        "2027-03-01T00:00:00-06:00",
        "2027-03-31T23:59:00-05:00",
        "2027-04-01T00:00:00-05:00",
        "2027-02-28T23:59:00-06:00",
      ]),
    ).toHaveLength(2);
  });
  it("F-34 AC-007 holds across the autumn change (November 2027, 7 November)", () => {
    expect(
      pick("2027-11", [
        "2027-11-01T00:00:00-05:00",
        "2027-11-30T23:59:00-06:00",
        "2027-12-01T00:00:00-06:00",
        "2027-10-31T23:59:00-05:00",
      ]),
    ).toHaveLength(2);
  });
  it("F-34 AC-003 leaves out other statuses and missing times", () => {
    const time = t("2027-03-05T18:00:00Z");
    expect(
      sessionsOfMonth([b("requested", time), b("confirmed")], "2027-03"),
    ).toEqual([]);
  });
});

describe("groupByStudioDay", () => {
  it("F-34 AC-006 groups by Chicago day in order, sessions by time, no empty days", () => {
    const a = { id: "a", agreedTime: t("2027-03-06T18:00:00Z") };
    const b2 = { id: "b", agreedTime: t("2027-03-05T16:00:00Z") };
    const c = { id: "c", agreedTime: t("2027-03-06T15:00:00Z") };
    const days = groupByStudioDay([a, b2, c]);
    expect(days.map((d) => d.date)).toEqual(["2027-03-05", "2027-03-06"]);
    expect(days[1]?.sessions.map((s) => s.id)).toEqual(["c", "a"]);
  });
  it("F-34 AC-006 a 23:30 Chicago session stays on its own day", () => {
    const late = { agreedTime: t("2027-03-06T05:30:00Z") }; // 23:30 CST on the 5th
    expect(groupByStudioDay([late])[0]?.date).toBe("2027-03-05");
  });
  it("F-34 AC-006 no sessions give no days", () => {
    expect(groupByStudioDay([])).toEqual([]);
  });
});
