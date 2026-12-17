import { describe, expect, it } from "vitest";
import type { BookingStatus } from "../src/entities";
import { galleriesDue, isGalleryOpen } from "../src/gallery";

const d = (iso: string) => new Date(iso);
const closesAt = d("2026-11-15T05:59:59.999Z");
const deleteAfter = d("2027-09-16T04:59:59.999Z");
const dates = { publishedAt: d("2026-09-15T17:00:00Z"), closesAt, deleteAfter };
const item = (status: BookingStatus, more = {}) => ({
  gallery: { id: "g", bookingId: "b", ...dates, ...more },
  status,
});
const closeIds = (
  status: BookingStatus,
  now: Date,
  more = {},
): string[] | undefined => {
  const result = galleriesDue([item(status, more)], now);
  return result.ok ? result.value.toClose.map((c) => c.galleryId) : undefined;
};
const before = new Date(closesAt.getTime() - 1);
const after = new Date(closesAt.getTime() + 1);

describe("F-21 AC-001 galleries to close", () => {
  it.each([
    ["gallery_open", closesAt, ["g"]],
    ["delivered", closesAt, ["g"]],
    ["gallery_open", after, ["g"]],
    ["gallery_open", before, []],
    ["closed", after, []],
    ["expired", after, []],
    ["confirmed", after, []],
    ["in_editing", after, []],
    ["cancelled_by_client", after, []],
    ["cancelled_by_studio", after, []],
  ] as const)("F-21 AC-001 %s at %s closes %j", (status, now, expected) => {
    expect(closeIds(status, now)).toEqual(expected);
  });

  it("F-21 AC-001 skips a gallery that is not published", () => {
    expect(closeIds("gallery_open", after, { publishedAt: undefined })).toEqual(
      [],
    );
  });

  it("F-21 AC-001 reopenedUntil replaces closesAt as the close time", () => {
    const reopenedUntil = d("2027-01-25T05:59:59.999Z");
    expect(closeIds("delivered", after, { reopenedUntil })).toEqual([]);
    expect(closeIds("delivered", reopenedUntil, { reopenedUntil })).toEqual([
      "g",
    ]);
    // an earlier closesAt does not close a reopened gallery
    expect(
      galleriesDue([item("delivered", { reopenedUntil })], reopenedUntil),
    ).toMatchObject({
      value: { toClose: [{ event: "closeAgain", reopened: true }] },
    });
  });
});

describe("F-21 AC-002 the window edge", () => {
  it("F-21 AC-002 open one millisecond before the close time, closed at it", () => {
    expect(isGalleryOpen(dates, "gallery_open", before)).toEqual({
      ok: true,
      value: true,
    });
    expect(isGalleryOpen(dates, "gallery_open", closesAt)).toEqual({
      ok: true,
      value: false,
    });
    expect(closeIds("gallery_open", before)).toEqual([]);
    expect(closeIds("gallery_open", closesAt)).toEqual(["g"]);
  });
});
