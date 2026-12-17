import { describe, expect, it } from "vitest";
import type { BookingStatus } from "../src/entities";
import { reopenedUntil } from "../src/gallery";
import { canRestore, classifyRestoringPayment } from "../src/gallery-restore";

const d = (iso: string) => new Date(iso);
const deleteAfter = d("2027-09-16T04:59:59.999Z");
const gallery = {
  publishedAt: d("2026-09-15T17:00:00Z"),
  closesAt: d("2026-11-15T05:59:59.999Z"),
  deleteAfter,
};
const settings = { reopenDays: 14 };
const until = (paid: string, g = gallery) => {
  const r = reopenedUntil(g, "closed", settings, d(paid));
  return r.ok ? r.value.toISOString() : r.error.code;
};

describe("F-21 AC-021 reopenedUntil", () => {
  it.each([
    // winter, end of the Chicago day 14 days on
    ["2027-01-10T18:00:00Z", "2027-01-25T05:59:59.999Z"],
    // spring forward 2027-03-14: the days after the change end at 05:00Z
    ["2027-03-05T18:00:00Z", "2027-03-20T04:59:59.999Z"],
    // fall back 2026-11-01 (closed gallery with a later deleteAfter)
    ["2026-10-20T18:00:00Z", "2026-11-04T05:59:59.999Z"],
    // exactly midnight Chicago counts as the new day
    ["2027-01-10T06:00:00Z", "2027-01-25T05:59:59.999Z"],
    // one millisecond before midnight is the previous day
    ["2027-01-10T05:59:59.999Z", "2027-01-24T05:59:59.999Z"],
    // the last day before deleteAfter is capped
    ["2027-09-15T12:00:00Z", deleteAfter.toISOString()],
    ["2027-09-02T12:00:00Z", deleteAfter.toISOString()],
  ])("F-21 AC-021 paid %s reopens until %s", (paid, expected) => {
    expect(until(paid)).toBe(expected);
  });

  it("F-21 AC-021 a payment at deleteAfter is refused", () => {
    expect(until(deleteAfter.toISOString())).toBe("storage_period_over");
  });
});

describe("F-21 AC-026 canRestore", () => {
  const now = d("2027-02-01T12:00:00Z");
  it.each([
    ["closed", {}, now, true],
    ["closed", {}, new Date(deleteAfter.getTime() - 1), true],
    ["closed", {}, deleteAfter, false],
    ["closed", { photosDeletedAt: now }, now, false],
    ["gallery_open", {}, now, false],
    ["delivered", {}, now, false],
    ["expired", {}, now, false],
    ["cancelled_by_client", {}, now, false],
  ] as const)("F-21 AC-026 %s %j at %s is %s", (status, more, at, expected) => {
    expect(canRestore({ ...gallery, ...more }, status, at)).toEqual({
      ok: true,
      value: expected,
    });
  });

  it("F-21 AC-026 restoring again reopens again, with no count limit", () => {
    const again = { ...gallery, reopenedUntil: d("2027-01-25T05:59:59.999Z") };
    const paid = d("2027-02-10T18:00:00Z");
    expect(canRestore(again, "closed", paid)).toEqual({
      ok: true,
      value: true,
    });
    expect(classifyRestoringPayment(again, "closed", settings, paid)).toEqual({
      ok: true,
      value: { action: "reopen", reopenedUntil: d("2027-02-25T05:59:59.999Z") },
    });
  });

  it("F-21 AC-026 rejects an invalid time or date", () => {
    expect(canRestore(gallery, "closed", d("x"))).toMatchObject({
      ok: false,
      error: { code: "invalid_time", path: ["now"] },
    });
    expect(
      canRestore({ ...gallery, deleteAfter: undefined }, "closed", now),
    ).toMatchObject({ ok: false, error: { code: "invalid_time" } });
  });
});

describe("F-21 AC-027 classifyRestoringPayment", () => {
  const paid = d("2027-02-01T12:00:00Z");
  const kind = (status: BookingStatus, more = {}, at = paid) => {
    const r = classifyRestoringPayment(
      { ...gallery, ...more },
      status,
      settings,
      at,
    );
    return r.ok
      ? r.value.action === "reopen"
        ? "reopen"
        : r.value.reason
      : r.error.code;
  };

  it.each([
    ["closed", {}, paid, "reopen"],
    ["gallery_open", {}, paid, "gallery_open"],
    ["delivered", {}, paid, "gallery_open"],
    ["expired", {}, paid, "photos_deleted"],
    ["closed", { photosDeletedAt: paid }, paid, "photos_deleted"],
    ["closed", {}, deleteAfter, "photos_deleted"],
    ["gallery_open", { photosDeletedAt: paid }, paid, "photos_deleted"],
    ["confirmed", {}, paid, "gallery_not_closed"],
  ] as const)("F-21 AC-027 %s %j gives %s", (status, more, at, _expected) => {
    expect(kind(status, more, at)).toBe(_expected);
  });

  it("F-21 AC-027 rejects an invalid time", () => {
    expect(kind("closed", {}, d("x"))).toBe("invalid_time");
  });
});
