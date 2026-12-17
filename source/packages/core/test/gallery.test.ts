import { describe, expect, it } from "vitest";
import { changeBooking } from "../src/booking-transitions";
import type { Booking, BookingStatus } from "../src/entities";
import {
  galleriesDue,
  galleryLifecycleStatus,
  isGalleryOpen,
  publishGallery,
  reopenedUntil,
  restoringFee,
} from "../src/gallery";
import { DEFAULT_PRICING_SETTINGS as settings } from "../src/pricing";

const d = (iso: string) => new Date(iso);
const okv = (value: unknown) => ({ ok: true, value });
const fail = (code: string, path?: unknown[]) => ({
  ok: false,
  error: path ? { code, path } : { code },
});
const publishedAt = d("2026-09-15T17:00:00Z");
const closesAt = d("2026-11-15T05:59:59.999Z"); // 2026-11-14, CST
const deleteAfter = d("2027-09-16T04:59:59.999Z"); // 2027-09-15, CDT
const dates = { publishedAt, closesAt, deleteAfter };
const reopened = { ...dates, reopenedUntil: d("2027-01-25T05:59:59.999Z") };

describe("F-04 AC-027 publishing", () => {
  it.each([publishedAt, d("2026-09-16T03:00:00Z")])(
    "F-04 AC-027 publishing at %s closes 60 days and deletes 365 days later, across daylight saving",
    (at) => {
      expect(publishGallery(at, settings)).toEqual(
        okv({ ...dates, publishedAt: at }),
      );
    },
  );

  it("F-04 AC-027 rejects an invalid time or day count", () => {
    expect(publishGallery(d("x"), settings)).toEqual(
      fail("invalid_time", ["publishedAt"]),
    );
    expect(
      publishGallery(publishedAt, { ...settings, storageDays: 0 }),
    ).toEqual(fail("invalid_days", ["settings", "storageDays"]));
  });
});

describe("F-04 AC-028 open gallery", () => {
  const before = d("2026-11-15T05:59:59.998Z");
  it.each([
    ["before closesAt", dates, "gallery_open", before, true],
    ["delivered, before closesAt", dates, "delivered", before, true],
    ["at closesAt", dates, "gallery_open", closesAt, false],
    ["not published", {}, "in_editing", before, false],
    ["open status, not published", {}, "gallery_open", before, false],
    ["closed", dates, "closed", before, false],
    ["expired", dates, "expired", before, false],
    [
      "restored, before reopenedUntil",
      reopened,
      "delivered",
      d("2027-01-20T00:00:00Z"),
      true,
    ],
    [
      "restored, at reopenedUntil",
      reopened,
      "delivered",
      reopened.reopenedUntil,
      false,
    ],
  ] as const)("F-04 AC-028 %s", (_, gallery, status, now, open) => {
    expect(isGalleryOpen(gallery, status, now)).toEqual(okv(open));
  });

  it("F-04 AC-028 rejects an invalid time or a missing close date", () => {
    expect(isGalleryOpen(dates, "gallery_open", d("x"))).toEqual(
      fail("invalid_time", ["now"]),
    );
    expect(isGalleryOpen({ publishedAt }, "gallery_open", publishedAt)).toEqual(
      fail("invalid_time", ["closesAt"]),
    );
  });
});

describe("F-04 AC-029 restoring", () => {
  it.each([
    ["2027-01-10T18:00:00Z", "2027-01-25T05:59:59.999Z"], // end of 2027-01-24
    ["2027-09-10T18:00:00Z", deleteAfter.toISOString()], // capped at deleteAfter
  ])("F-04 AC-029 paid at %s, the gallery reopens until %s", (paid, until) => {
    expect(restoringFee(dates, "closed", settings, d(paid))).toEqual(okv(2000));
    expect(reopenedUntil(dates, "closed", settings, d(paid))).toEqual(
      okv(d(until)),
    );
  });

  it("F-04 AC-029 restoring is refused unless closed and before deleteAfter", () => {
    const now = d("2027-01-10T18:00:00Z");
    expect(restoringFee(dates, "gallery_open", settings, now)).toEqual(
      fail("gallery_not_closed", ["status"]),
    );
    expect(restoringFee(dates, "expired", settings, now)).toEqual(
      fail("gallery_not_closed", ["status"]),
    );
    expect(reopenedUntil(dates, "closed", settings, deleteAfter)).toEqual(
      fail("storage_period_over"),
    );
    expect(
      restoringFee(dates, "closed", { restoringFeeCents: 1.5 }, now),
    ).toEqual(fail("invalid_amount", ["settings", "restoringFeeCents"]));
    expect(reopenedUntil(dates, "closed", { reopenDays: 0 }, now)).toEqual(
      fail("invalid_days", ["settings", "reopenDays"]),
    );
  });

  it("F-04 AC-029 closing records the state before it; restoring returns to it, also after closeAgain", () => {
    const now = d("2027-01-10T18:00:00Z");
    let booking = {
      status: "gallery_open",
      reschedules: [],
    } as unknown as Booking;
    const steps = [
      ["close", "system", "closed"],
      ["restoringPaid", "payment", "gallery_open"],
      ["balancePaid", "payment", "delivered"],
      ["closeAgain", "system", "closed"],
      ["restoringPaid", "payment", "delivered"],
    ] as const;
    for (const [event, actor, status] of steps) {
      const reopened = event === "closeAgain";
      const changed = changeBooking({ booking, event, actor, now, reopened });
      expect(changed.ok && changed.value.booking.status).toBe(status);
      if (!changed.ok) return;
      booking = changed.value.booking;
    }
  });
});

describe("F-04 AC-030 daily job", () => {
  const now = d("2027-02-01T12:00:00Z");
  const gallery = (id: string, more = {}) => ({
    id,
    bookingId: `b-${id}`,
    ...dates,
    ...more,
  });
  const item = (id: string, status: BookingStatus, more = {}) => ({
    gallery: gallery(id, more),
    status,
  });

  it("F-04 AC-030 lists galleries to close and to delete, disjoint, expired in neither", () => {
    const result = galleriesDue(
      [
        item("open", "gallery_open", { closesAt: d("2027-03-01T00:00:00Z") }),
        item("due", "gallery_open"),
        item("again", "delivered", reopened),
        item("closed", "closed"),
        item("gone", "closed", { deleteAfter: d("2027-01-01T00:00:00Z") }),
        item("expired", "expired", { deleteAfter: d("2027-01-01T00:00:00Z") }),
        item("editing", "in_editing", { publishedAt: undefined }),
      ],
      now,
    );
    expect(result).toEqual(
      okv({
        toClose: [
          {
            galleryId: "due",
            bookingId: "b-due",
            event: "close",
            reopened: false,
          },
          {
            galleryId: "again",
            bookingId: "b-again",
            event: "closeAgain",
            reopened: true,
          },
        ],
        toDelete: [{ galleryId: "gone", bookingId: "b-gone" }],
      }),
    );
  });

  it("F-04 AC-030 rejects an invalid time or a missing date with its index", () => {
    expect(galleriesDue([], d("x"))).toEqual(fail("invalid_time", ["now"]));
    expect(
      galleriesDue([item("a", "closed", { deleteAfter: undefined })], now),
    ).toEqual(fail("invalid_time", ["galleries", 0, "gallery", "deleteAfter"]));
    expect(
      galleriesDue([item("a", "delivered", { closesAt: undefined })], now),
    ).toEqual(fail("invalid_time", ["galleries", 0, "gallery", "closesAt"]));
  });
});

describe("F-21 AC-030 galleries past deleteAfter", () => {
  const past = d("2027-09-16T05:00:00Z");
  const g = (id: string, more = {}) => ({
    id,
    bookingId: `b-${id}`,
    ...dates,
    ...more,
  });

  it("F-21 AC-030 a gallery still open past deleteAfter is closed and deleted; none before the edge or once photos are deleted", () => {
    const result = galleriesDue(
      [
        { gallery: g("open"), status: "gallery_open" },
        { gallery: g("closed"), status: "closed" },
        {
          gallery: g("deleted", { photosDeletedAt: past }),
          status: "closed",
        },
      ],
      past,
    );
    expect(result).toMatchObject({ ok: true });
    if (!result.ok) return;
    expect(result.value.toClose.map((c) => c.galleryId)).toEqual(["open"]);
    expect(result.value.toDelete.map((c) => c.galleryId)).toEqual([
      "open",
      "closed",
    ]);
    const edge = galleriesDue(
      [{ gallery: g("open"), status: "gallery_open" }],
      new Date(deleteAfter.getTime() - 1),
    );
    expect(edge).toMatchObject({ value: { toDelete: [] } });
  });
});

describe("F-21 AC-045 galleryLifecycleStatus", () => {
  const reopenedAt = d("2027-01-25T05:59:59.999Z");
  it.each([
    ["gallery_open", {}, "open"],
    ["delivered", {}, "open"],
    ["gallery_open", { reopenedUntil: reopenedAt }, "restored"],
    ["closed", { reopenedUntil: reopenedAt }, "closed"],
    ["closed", {}, "closed"],
    ["expired", {}, "photos_deleted"],
    ["closed", { photosDeletedAt: reopenedAt }, "photos_deleted"],
    ["in_editing", {}, undefined],
    ["gallery_open", { publishedAt: undefined }, undefined],
  ] as const)("F-21 AC-045 %s %j shows %s", (status, more, expected) => {
    expect(galleryLifecycleStatus({ ...dates, ...more }, status)).toBe(
      expected,
    );
  });
});
