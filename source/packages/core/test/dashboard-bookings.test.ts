import { describe, expect, it } from "vitest";
import {
  bookingStateCounts,
  limitRows,
  requestsToAnswer,
  upcomingSessions,
} from "../src/dashboard-bookings";
import { BOOKING_STATUSES } from "../src/booking-state";
import type { BookingStatus } from "../src/entities";

const now = new Date("2026-06-10T15:00:00Z");
const hours = (h: number) => new Date(now.getTime() + h * 3_600_000);

describe("F-23 bookingStateCounts", () => {
  it("F-23 AC-002 gives every state a zero with no bookings", () => {
    const counts = bookingStateCounts([]);
    expect(Object.keys(counts).sort()).toEqual([...BOOKING_STATUSES].sort());
    expect(Object.values(counts).every((n) => n === 0)).toBe(true);
  });

  it("F-23 AC-001 counts each of the 11 states and the sum is the number of bookings", () => {
    const statuses: BookingStatus[] = [
      ...BOOKING_STATUSES,
      "requested",
      "requested",
      "confirmed",
    ];
    const counts = bookingStateCounts(statuses.map((status) => ({ status })));
    expect(BOOKING_STATUSES).toHaveLength(11);
    expect(counts.requested).toBe(3);
    expect(counts.confirmed).toBe(2);
    expect(counts.expired).toBe(1);
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(
      statuses.length,
    );
  });
});

describe("F-23 requestsToAnswer", () => {
  it("F-23 AC-004 lists only requested bookings, oldest first", () => {
    const rows = [
      { id: "a", status: "requested" as const, createdAt: hours(-1) },
      { id: "b", status: "confirmed" as const, createdAt: hours(-9) },
      { id: "c", status: "requested" as const, createdAt: hours(-5) },
    ];
    expect(requestsToAnswer(rows).map((r) => r.id)).toEqual(["c", "a"]);
  });
});

describe("F-23 upcomingSessions", () => {
  const row = (id: string, status: BookingStatus, agreedTime?: Date) => ({
    id,
    status,
    ...(agreedTime && { agreedTime }),
  });

  it("F-23 AC-005 lists confirmed sessions in the next 14 days, soonest first", () => {
    const rows = [
      row("late", "confirmed", hours(24 * 10)),
      row("soon", "confirmed", hours(2)),
      row("past", "confirmed", hours(-1)),
      row("far", "confirmed", hours(24 * 15)),
      row("open", "awaiting_deposit", hours(5)),
      row("none", "confirmed"),
    ];
    expect(upcomingSessions(rows, now).map((r) => r.id)).toEqual([
      "soon",
      "late",
    ]);
  });

  it("F-23 AC-005 ends the window at the end of the Chicago day 14 days ahead", () => {
    // now is 10:00 CDT on 2026-06-10; the window ends 2026-06-24 23:59:59.999 CDT
    const rows = [
      row("in", "confirmed", new Date("2026-06-25T04:59:00Z")),
      row("out", "confirmed", new Date("2026-06-25T05:00:00Z")),
    ];
    expect(upcomingSessions(rows, now).map((r) => r.id)).toEqual(["in"]);
  });

  it("F-23 AC-038 uses the clock passed in", () => {
    const rows = [row("a", "confirmed", hours(2))];
    expect(upcomingSessions(rows, hours(3))).toEqual([]);
    expect(upcomingSessions(rows, now)).toHaveLength(1);
  });

  it("F-23 AC-009 gives an empty list with nothing to list", () => {
    expect(upcomingSessions([], now)).toEqual([]);
  });
});

describe("F-23 limitRows", () => {
  const list = Array.from({ length: 13 }, (_, i) => i);

  it("F-23 AC-004 shows 10 rows and the count of the rest", () => {
    expect(limitRows(list, 10)).toEqual({ rows: list.slice(0, 10), more: 3 });
  });

  it("F-23 AC-004 shows all rows with no more when 10 or fewer", () => {
    expect(limitRows(list.slice(0, 10), 10)).toEqual({
      rows: list.slice(0, 10),
      more: 0,
    });
    expect(limitRows([], 10)).toEqual({ rows: [], more: 0 });
  });
});
