import { describe, expect, it } from "vitest";
import type { BookingStatus } from "../src/entities";
import { remindersDue } from "../src/gallery-reminders";

const d = (iso: string) => new Date(iso);
const DAY = 24 * 60 * 60 * 1000;
const closesAt = d("2026-11-15T05:59:59.999Z");
const deleteAfter = d("2027-09-16T04:59:59.999Z");
const gallery = (more = {}) => ({
  id: "g",
  bookingId: "b",
  publishedAt: d("2026-09-15T17:00:00Z"),
  closesAt,
  deleteAfter,
  ...more,
});
const run = (status: BookingStatus, now: Date, more = {}) => {
  const result = remindersDue([{ gallery: gallery(more), status }], now);
  return result.ok ? result.value.map((r) => [r.kind, r.forDate]) : result;
};
const at = (end: Date, offset: number) => new Date(end.getTime() + offset);

describe("F-21 AC-038 reminders due", () => {
  it.each([
    ["one ms before the window", -7 * DAY - 1, []],
    ["at the 7 day edge", -7 * DAY, [["closing", closesAt]]],
    ["inside the window", -2 * DAY, [["closing", closesAt]]],
    ["one ms before the close time", -1, [["closing", closesAt]]],
    ["at the close time", 0, []],
    ["after the close time", DAY, []],
  ])("F-21 AC-038 closing reminder %s", (_name, offset, expected) => {
    expect(run("gallery_open", at(closesAt, offset))).toEqual(expected);
    expect(run("delivered", at(closesAt, offset))).toEqual(expected);
  });

  it.each([
    ["one ms before the window", -30 * DAY - 1, []],
    ["at the 30 day edge", -30 * DAY, [["deletion", deleteAfter]]],
    ["inside the window", -DAY, [["deletion", deleteAfter]]],
    ["at the deletion time", 0, []],
    ["after the deletion time", DAY, []],
  ])("F-21 AC-038 deletion reminder %s", (_name, offset, expected) => {
    expect(run("closed", at(deleteAfter, offset))).toEqual(expected);
  });

  it("F-21 AC-038 a closed gallery gets no closing reminder, an open one no deletion reminder", () => {
    expect(run("closed", at(closesAt, -DAY))).toEqual([]);
    expect(run("gallery_open", at(deleteAfter, -DAY))).toEqual([]);
  });

  it("F-21 AC-038 lists several galleries with their ids", () => {
    const result = remindersDue(
      [
        { gallery: gallery({ id: "a", bookingId: "ba" }), status: "delivered" },
        { gallery: gallery({ id: "b" }), status: "closed" },
      ],
      at(closesAt, -DAY),
    );
    expect(result).toEqual({
      ok: true,
      value: [
        { galleryId: "a", bookingId: "ba", kind: "closing", forDate: closesAt },
      ],
    });
  });

  it("F-21 AC-038 rejects an invalid time with its path", () => {
    expect(remindersDue([], d("x"))).toEqual({
      ok: false,
      error: { code: "invalid_time", path: ["now"] },
    });
    expect(
      remindersDue(
        [{ gallery: gallery({ closesAt: undefined }), status: "delivered" }],
        closesAt,
      ),
    ).toEqual({
      ok: false,
      error: {
        code: "invalid_time",
        path: ["galleries", 0, "gallery", "closesAt"],
      },
    });
  });
});

describe("F-21 AC-040 once per date", () => {
  const now = at(closesAt, -DAY);

  it("F-21 AC-040 a sent reminder for the date is not due again", () => {
    const reminders = [
      { kind: "closing" as const, forDate: closesAt, state: "sent" as const },
    ];
    expect(run("gallery_open", now, { reminders })).toEqual([]);
  });

  it("F-21 AC-042 a failed reminder for the date stays due while its time has not passed", () => {
    const reminders = [
      { kind: "closing" as const, forDate: closesAt, state: "failed" as const },
    ];
    expect(run("gallery_open", now, { reminders })).toEqual([
      ["closing", closesAt],
    ]);
    expect(run("gallery_open", at(closesAt, DAY), { reminders })).toEqual([]);
  });

  it("F-21 AC-040 a restore that moves reopenedUntil allows a new closing reminder", () => {
    const reopenedUntil = d("2027-01-25T05:59:59.999Z");
    const reminders = [
      { kind: "closing" as const, forDate: closesAt, state: "sent" as const },
    ];
    expect(
      run("delivered", at(reopenedUntil, -2 * DAY), {
        reminders,
        reopenedUntil,
      }),
    ).toEqual([["closing", reopenedUntil]]);
  });

  it("F-21 AC-040 a closing record does not stop the deletion reminder", () => {
    const reminders = [
      {
        kind: "closing" as const,
        forDate: deleteAfter,
        state: "sent" as const,
      },
    ];
    expect(run("closed", at(deleteAfter, -DAY), { reminders })).toEqual([
      ["deletion", deleteAfter],
    ]);
  });
});

describe("F-21 AC-041 no reminder for a time already past", () => {
  it("F-21 AC-041 a restore giving fewer than 7 days still reminds only while the date is ahead", () => {
    const reopenedUntil = d("2027-01-25T05:59:59.999Z");
    expect(run("delivered", at(reopenedUntil, DAY), { reopenedUntil })).toEqual(
      [],
    );
  });

  it("F-21 AC-041 a closed gallery past deleteAfter gets none", () => {
    expect(run("closed", at(deleteAfter, 5 * DAY))).toEqual([]);
  });
});

describe("F-21 AC-044 statuses that never remind", () => {
  it.each([
    "expired",
    "cancelled_by_client",
    "cancelled_by_studio",
    "declined",
    "requested",
    "confirmed",
    "in_editing",
  ] as const)("F-21 AC-044 %s gets none", (status) => {
    expect(run(status, at(closesAt, -DAY))).toEqual([]);
    expect(run(status, at(deleteAfter, -DAY))).toEqual([]);
  });

  it("F-21 AC-044 an unpublished gallery or one with deleted photos gets none", () => {
    expect(
      run("gallery_open", at(closesAt, -DAY), { publishedAt: undefined }),
    ).toEqual([]);
    expect(
      run("closed", at(deleteAfter, -DAY), { photosDeletedAt: deleteAfter }),
    ).toEqual([]);
  });
});
