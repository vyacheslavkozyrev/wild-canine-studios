import { describe, expect, it } from "vitest";
import { BOOKING_STATUSES } from "../src/booking-state";
import type { Booking } from "../src/entities";
import {
  bookingAfterUpload,
  canRemovePhotos,
  canUploadPhotos,
  deliveryDueStatus,
  isStaleUpload,
  photoRetryAllowed,
} from "../src/photo-rules";

const now = new Date("2026-12-12T18:00:00Z");
const booking = (status: string) =>
  ({ id: "b1", status }) as unknown as Booking;

describe("F-17 AC-004 who may upload", () => {
  it.each(BOOKING_STATUSES)("F-17 AC-004 upload for %s", (status) => {
    expect(canUploadPhotos(status)).toBe(
      status === "confirmed" || status === "in_editing",
    );
  });
});

describe("F-17 AC-041 who may remove", () => {
  it.each(BOOKING_STATUSES)("F-17 AC-041 remove for %s", (status) => {
    expect(canRemovePhotos(status)).toBe(
      status === "confirmed" || status === "in_editing",
    );
  });
});

describe("F-17 AC-016 stale upload", () => {
  const photo = (state: string, updatedAt: string) =>
    ({ state, updatedAt }) as never;
  it.each([
    ["uploading", "2026-12-11T18:00:00.000Z", true],
    ["uploading", "2026-12-11T18:00:01.000Z", false],
    ["processing", "2026-12-01T18:00:00.000Z", false],
    ["uploading", "garbage", false],
  ])("F-17 AC-016 %s updated %s is stale: %s", (state, at, stale) => {
    expect(isStaleUpload(photo(state, at), now)).toBe(stale);
  });
  it("F-17 AC-016 an invalid now is never stale", () => {
    expect(
      isStaleUpload(photo("uploading", "2020-01-01T00:00:00Z"), new Date(NaN)),
    ).toBe(false);
  });
});

describe("F-17 AC-033 retry", () => {
  it.each([
    ["failed", "preview_failed", true],
    ["failed", "not_an_image", false],
    ["failed", "original_missing", false],
    ["failed", undefined, false],
    ["ready", undefined, false],
  ])("F-17 AC-033 %s %s retry: %s", (state, failureReason, allowed) => {
    expect(photoRetryAllowed({ state, failureReason } as never)).toBe(allowed);
  });
});

describe("F-17 AC-002 AC-003 delivery due status", () => {
  it.each([
    ["2026-12-15", false, { kind: "in_days", days: 3 }],
    ["2026-12-12", false, { kind: "today" }],
    ["2026-12-09", false, { kind: "overdue", days: 3 }],
    ["2026-12-09", true, { kind: "published" }],
  ])("F-17 AC-003 due %s published %s", (due, published, expected) => {
    expect(deliveryDueStatus(due, published, now)).toEqual({
      ok: true,
      value: expected,
    });
  });

  it("F-17 AC-002 counts Chicago days: 03:00 UTC is still the day before", () => {
    const late = new Date("2026-12-13T03:00:00Z");
    expect(deliveryDueStatus("2026-12-13", false, late)).toEqual({
      ok: true,
      value: { kind: "in_days", days: 1 },
    });
  });

  it("F-17 AC-002 refuses a bad date or time", () => {
    expect(deliveryDueStatus("soon", false, now)).toMatchObject({ ok: false });
    expect(deliveryDueStatus("2026-12-12", false, new Date(NaN))).toMatchObject(
      { ok: false },
    );
  });
});

describe("F-17 AC-014 AC-042 first upload step", () => {
  it("F-17 AC-014 moves a confirmed booking to in_editing", () => {
    const result = bookingAfterUpload(booking("confirmed"), now);
    expect(result.ok && result.value.status).toBe("in_editing");
  });

  it("F-17 AC-014 leaves an in_editing booking as it is", () => {
    const b = booking("in_editing");
    expect(bookingAfterUpload(b, now)).toEqual({ ok: true, value: b });
  });

  it.each(["requested", "awaiting_deposit", "gallery_open", "closed"])(
    "F-17 AC-004 refuses %s",
    (status) => {
      expect(bookingAfterUpload(booking(status), now)).toMatchObject({
        ok: false,
        error: { code: "transition_not_allowed" },
      });
    },
  );

  it("F-17 AC-042 removing photos has no rule that steps the booking back", () => {
    expect(canRemovePhotos("in_editing")).toBe(true);
  });
});
