import { describe, expect, it } from "vitest";
import {
  bookingFilter,
  isOverdue,
  overdueDeposits,
  parseBookingFilter,
  type ListedBooking,
} from "../src/booking-lists";
import type { BookingStatus } from "../src/entities";

const at = (day: number) => new Date(Date.UTC(2026, 5, day));
const row = (
  id: string,
  status: BookingStatus,
  created: number,
  deadline?: Date,
): ListedBooking & { id: string } => ({
  id,
  status,
  createdAt: at(created),
  ...(deadline && { depositDeadline: deadline }),
});
const rows = [
  row("a", "confirmed", 9),
  row("b", "requested", 1),
  row("c", "awaiting_deposit", 5, at(20)),
  row("d", "requested", 3),
  row("e", "declined", 8),
  row("f", "expired", 7),
  row("g", "cancelled_by_client", 6),
  row("h", "cancelled_by_studio", 4),
];
const ids = (list: { id: string }[]) => list.map((b) => b.id).join("");

describe("F-16 AC-001 bookingFilter", () => {
  it.each([
    ["open", "cdb"],
    ["requested", "db"],
    ["awaiting_deposit", "c"],
    ["confirmed", "a"],
    ["declined", "e"],
    ["cancelled", "gh"],
    ["all", "cdbaefgh"],
  ] as const)("filter %s shows %s, newest first", (filter, expected) => {
    expect(ids(bookingFilter(rows, filter))).toBe(expected);
  });
  it("puts requested and awaiting first in the all list", () => {
    const all = bookingFilter(rows, "all");
    expect(all.slice(0, 3).map((b) => b.status)).toEqual([
      "awaiting_deposit",
      "requested",
      "requested",
    ]);
    expect(ids(bookingFilter(rows, "declined"))).not.toContain("f");
  });
  it("does not change its input", () => {
    const before = ids(rows);
    bookingFilter(rows, "all");
    expect(ids(rows)).toBe(before);
  });
  it.each([
    ["confirmed", "confirmed"],
    ["nonsense", "open"],
    [undefined, "open"],
    [["all"], "open"],
  ])("parses %s as %s", (value, expected) => {
    expect(parseBookingFilter(value)).toBe(expected);
  });
});

describe("F-16 AC-002 isOverdue", () => {
  const deadline = at(10);
  it.each([
    ["awaiting_deposit", new Date(deadline.getTime() - 1), false],
    ["awaiting_deposit", deadline, true],
    ["awaiting_deposit", new Date(deadline.getTime() + 1), true],
    ["requested", at(30), false],
    ["confirmed", at(30), false],
  ] as const)("%s at %s is overdue: %s", (status, now, expected) => {
    expect(isOverdue({ status, depositDeadline: deadline }, now)).toBe(
      expected,
    );
  });
  it("is not overdue without a deadline", () => {
    expect(isOverdue({ status: "awaiting_deposit" }, at(30))).toBe(false);
  });
});

describe("F-16 AC-026 AC-027 overdueDeposits", () => {
  it("returns the awaiting bookings past their deadline, oldest deadline first", () => {
    const list = [
      row("x", "awaiting_deposit", 1, at(12)),
      row("y", "awaiting_deposit", 2, at(10)),
      row("z", "awaiting_deposit", 3, at(20)),
      row("p", "confirmed", 4, at(5)),
      row("q", "requested", 5),
      row("r", "expired", 6, at(5)),
    ];
    expect(ids(overdueDeposits(list, at(15)))).toBe("yx");
  });
  it("skips a booking whose deposit arrived (confirmed) and an empty list", () => {
    expect(overdueDeposits([row("p", "confirmed", 1, at(5))], at(15))).toEqual(
      [],
    );
    expect(overdueDeposits([], at(15))).toEqual([]);
  });
});
