import { describe, expect, it } from "vitest";
import {
  galleriesClosing,
  photosBeingDeleted,
  type GalleryForDashboard,
} from "../src/dashboard-galleries";

const now = new Date("2026-06-10T17:00:00Z");
const d = (s: string) => new Date(s);

const g = (
  bookingId: string,
  status: GalleryForDashboard["status"],
  gallery: Partial<GalleryForDashboard["gallery"]> = {},
): GalleryForDashboard => ({ status, gallery: { bookingId, ...gallery } });

describe("F-23 galleriesClosing", () => {
  it("F-23 AC-026 lists open galleries closing within 30 days, earliest first, with delivered flag", () => {
    const rows = galleriesClosing(
      [
        g("b", "gallery_open", { closesAt: d("2026-06-25T12:00:00Z") }),
        g("a", "delivered", { closesAt: d("2026-06-15T12:00:00Z") }),
        g("c", "gallery_open", {
          closesAt: d("2026-06-12T12:00:00Z"),
          reopenedUntil: d("2026-06-30T12:00:00Z"),
        }),
        g("closed", "closed", { closesAt: d("2026-06-12T12:00:00Z") }),
        g("past", "gallery_open", { closesAt: d("2026-06-01T12:00:00Z") }),
      ],
      now,
    );
    expect(rows.map((r) => r.bookingId)).toEqual(["a", "b", "c"]);
    expect(rows.map((r) => r.delivered)).toEqual([true, false, false]);
    expect(rows[2]?.closesAt).toEqual(d("2026-06-30T12:00:00Z"));
  });

  it("F-23 AC-028 includes the end of day 30 and excludes day 31", () => {
    const rows = galleriesClosing(
      [
        g("in", "gallery_open", { closesAt: d("2026-07-11T04:59:59Z") }),
        g("out", "gallery_open", { closesAt: d("2026-07-11T05:00:00Z") }),
      ],
      now,
    );
    expect(rows.map((r) => r.bookingId)).toEqual(["in"]);
  });

  it("F-23 AC-029 shows the reminder status without contact data", () => {
    const closesAt = d("2026-06-15T12:00:00Z");
    const rows = galleriesClosing(
      [
        g("s", "gallery_open", {
          closesAt,
          reminders: [{ kind: "closing", forDate: closesAt, state: "sent" }],
        }),
        g("f", "gallery_open", {
          closesAt,
          reminders: [{ kind: "closing", forDate: closesAt, state: "failed" }],
        }),
        g("n", "gallery_open", {
          closesAt,
          reminders: [
            {
              kind: "closing",
              forDate: d("2026-06-01T00:00:00Z"),
              state: "sent",
            },
          ],
        }),
      ],
      now,
    );
    expect(rows.map((r) => r.reminder)).toEqual([
      "sent",
      "failed",
      "not_yet_due",
    ]);
    expect(Object.keys(rows[0] ?? {}).sort()).toEqual([
      "bookingId",
      "closesAt",
      "delivered",
      "reminder",
    ]);
  });

  it("F-23 AC-030 returns an empty list when nothing closes", () => {
    expect(galleriesClosing([], now)).toEqual([]);
  });

  it("F-23 AC-038 an invalid clock gives no rows", () => {
    expect(galleriesClosing([g("a", "gallery_open")], new Date("x"))).toEqual(
      [],
    );
  });
});

describe("F-23 photosBeingDeleted", () => {
  it("F-23 AC-027 lists stored photos due for deletion within 30 days, earliest first", () => {
    const rows = photosBeingDeleted(
      [
        g("b", "closed", { deleteAfter: d("2026-07-01T12:00:00Z") }),
        g("a", "closed", { deleteAfter: d("2026-06-20T12:00:00Z") }),
        g("gone", "closed", {
          deleteAfter: d("2026-06-20T12:00:00Z"),
          photosDeletedAt: d("2026-06-09T12:00:00Z"),
        }),
        g("far", "closed", { deleteAfter: d("2026-08-01T12:00:00Z") }),
        g("none", "closed"),
      ],
      now,
    );
    expect(rows.map((r) => r.bookingId)).toEqual(["a", "b"]);
  });

  it("F-23 AC-028 includes the end of day 30 and excludes day 31", () => {
    const rows = photosBeingDeleted(
      [
        g("in", "closed", { deleteAfter: d("2026-07-11T04:59:59Z") }),
        g("out", "closed", { deleteAfter: d("2026-07-11T05:00:00Z") }),
      ],
      now,
    );
    expect(rows.map((r) => r.bookingId)).toEqual(["in"]);
  });

  it("F-23 AC-029 shows the deletion reminder status", () => {
    const deleteAfter = d("2026-06-20T12:00:00Z");
    const rows = photosBeingDeleted(
      [
        g("s", "closed", {
          deleteAfter,
          reminders: [
            { kind: "deletion", forDate: deleteAfter, state: "sent" },
          ],
        }),
        g("f", "closed", {
          deleteAfter,
          reminders: [
            { kind: "deletion", forDate: deleteAfter, state: "failed" },
          ],
        }),
        g("n", "closed", { deleteAfter }),
      ],
      now,
    );
    expect(rows.map((r) => r.reminder)).toEqual([
      "sent",
      "failed",
      "not_yet_due",
    ]);
  });

  it("F-23 AC-030 returns an empty list when nothing is deleted soon", () => {
    expect(photosBeingDeleted([], now)).toEqual([]);
  });
});
