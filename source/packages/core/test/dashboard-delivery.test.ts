import { describe, expect, it } from "vitest";
import { photosToDeliver, waitingForClient } from "../src/dashboard-delivery";
import type { BookingStatus } from "../src/entities";

const b = (id: string, status: BookingStatus, deliveryDueDate?: string) => ({
  id,
  status,
  ...(deliveryDueDate ? { deliveryDueDate } : {}),
});

describe("F-23 photosToDeliver", () => {
  const now = new Date("2026-06-10T17:00:00Z");

  it("F-23 AC-010 lists confirmed and in-editing bookings, earliest due first, with flags", () => {
    const rows = photosToDeliver(
      [
        b("late", "in_editing", "2026-06-20"),
        b("over", "confirmed", "2026-06-09"),
        b("soon", "confirmed", "2026-06-13"),
        b("edge", "confirmed", "2026-06-14"),
        b("open", "gallery_open", "2026-06-01"),
        b("req", "requested"),
      ],
      now,
    );
    expect(rows.map((r) => r.bookingId)).toEqual([
      "over",
      "soon",
      "edge",
      "late",
    ]);
    expect(rows.map((r) => [r.overdue, r.dueSoon])).toEqual([
      [true, false],
      [false, true],
      [false, false],
      [false, false],
    ]);
  });

  it("F-23 AC-011 shows the stored due date as it is, a booking without one last", () => {
    const rows = photosToDeliver(
      [b("none", "confirmed"), b("hol", "confirmed", "2026-12-26")],
      now,
    );
    expect(rows.map((r) => r.dueDate)).toEqual(["2026-12-26", undefined]);
    expect(rows[1]).toMatchObject({ overdue: false, dueSoon: false });
  });

  it.each([
    ["2026-03-08T05:59:00Z", "2026-03-07", false, true], // 23:59 Mar 7 Chicago (CST)
    ["2026-03-08T06:00:00Z", "2026-03-07", true, false], // 00:00 Mar 8, the clocks go forward at 02:00
    ["2026-03-09T04:59:00Z", "2026-03-08", false, true], // 23:59 Mar 8 (CDT)
    ["2026-03-09T05:00:00Z", "2026-03-08", true, false],
    ["2026-11-01T04:59:00Z", "2026-10-31", false, true], // 23:59 Oct 31 (CDT)
    ["2026-11-01T05:00:00Z", "2026-10-31", true, false],
    ["2026-11-02T05:59:00Z", "2026-11-01", false, true], // 23:59 Nov 1 (CST)
    ["2026-11-02T06:00:00Z", "2026-11-01", true, false],
  ])(
    "F-23 AC-012 uses the Chicago day: %s due %s",
    (instant, due, overdue, dueSoon) => {
      const [row] = photosToDeliver(
        [b("x", "confirmed", due)],
        new Date(instant),
      );
      expect(row?.overdue).toBe(overdue);
      expect(row?.dueSoon).toBe(dueSoon);
    },
  );

  it("F-23 AC-038 reads time only from the argument", () => {
    const list = [b("x", "confirmed", "2026-06-10")];
    expect(
      photosToDeliver(list, new Date("2026-06-11T05:00:00Z"))[0]?.overdue,
    ).toBe(true);
    expect(
      photosToDeliver(list, new Date("2026-06-11T04:00:00Z"))[0]?.dueSoon,
    ).toBe(true);
    expect(photosToDeliver(list, new Date(Number.NaN))).toEqual([]);
  });
});

describe("F-23 waitingForClient", () => {
  const now = new Date("2026-06-10T17:00:00Z");
  const g = (bookingId: string, published?: string) => ({
    id: `g-${bookingId}`,
    bookingId,
    ...(published ? { publishedAt: new Date(published) } : {}),
  });

  it("F-23 AC-013 splits selecting and awaiting payment, oldest first with days", () => {
    const rows = waitingForClient(
      [b("a", "gallery_open"), b("b", "gallery_open"), b("c", "gallery_open")],
      [
        g("a", "2026-06-08T15:00:00Z"),
        g("b", "2026-06-01T15:00:00Z"),
        g("c", "2026-06-05T15:00:00Z"),
      ],
      [{ galleryId: "g-b", status: "awaiting_payment" }],
      now,
    );
    expect(rows).toEqual([
      { bookingId: "b", stage: "awaiting_payment", daysSincePublished: 9 },
      { bookingId: "c", stage: "selecting", daysSincePublished: 5 },
      { bookingId: "a", stage: "selecting", daysSincePublished: 2 },
    ]);
  });

  it("F-23 AC-014 leaves out delivered, closed, unpublished and paid", () => {
    const rows = waitingForClient(
      [
        b("d", "delivered"),
        b("c", "closed"),
        b("u", "gallery_open"),
        b("p", "gallery_open"),
      ],
      [
        g("d", "2026-06-01T15:00:00Z"),
        g("c", "2026-06-01T15:00:00Z"),
        g("u"),
        g("p", "2026-06-01T15:00:00Z"),
      ],
      [{ galleryId: "g-p", status: "paid" }],
      now,
    );
    expect(rows).toEqual([]);
  });

  it("F-23 AC-038 counts Chicago days from the passed clock", () => {
    const list = [b("a", "gallery_open")];
    const gal = [g("a", "2026-06-09T04:00:00Z")]; // Jun 8 23:00 Chicago
    expect(
      waitingForClient(list, gal, [], new Date("2026-06-10T04:59:00Z"))[0]
        ?.daysSincePublished,
    ).toBe(1);
    expect(
      waitingForClient(list, gal, [], new Date("2026-06-10T05:00:00Z"))[0]
        ?.daysSincePublished,
    ).toBe(2);
    expect(waitingForClient(list, gal, [], new Date(Number.NaN))).toEqual([]);
  });
});
