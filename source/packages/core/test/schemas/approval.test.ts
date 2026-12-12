import { describe, expect, it } from "vitest";
import { validateApproval, validateDecline } from "../../src/schemas/approval";

const now = new Date("2026-12-03T12:00:00Z");

describe("F-04 approval and decline schemas", () => {
  it("F-04 AC-042 accepts an agreed time in the future for an any-date booking", () => {
    expect(
      validateApproval({ agreedTime: "2026-12-10T09:00:00-06:00" }, false, now),
    ).toEqual({
      ok: true,
      value: { agreedTime: new Date("2026-12-10T15:00:00Z") },
    });
  });

  it("F-04 AC-042 accepts a holiday approval without a time", () => {
    expect(validateApproval({}, true, now)).toEqual({ ok: true, value: {} });
  });

  it.each([
    [false, {}, "required"],
    [false, { agreedTime: "next Tuesday" }, "required"],
    [false, { agreedTime: "2026-12-03T12:00:00Z" }, "time_in_past"],
    [false, { agreedTime: "2026-12-01T12:00:00Z" }, "time_in_past"],
    [true, { agreedTime: "2026-12-10T15:00:00Z" }, "agreed_time_not_allowed"],
  ] as const)(
    "F-04 AC-042 holiday %s with %j fails: %s",
    (holiday, input, code) => {
      expect(validateApproval(input, holiday, now)).toEqual({
        ok: false,
        error: { code, path: ["agreedTime"] },
      });
    },
  );

  it.each([
    [{}, undefined],
    [{ note: "   " }, undefined],
    [{ note: " Fully booked that week " }, "Fully booked that week"],
    [{ note: "x".repeat(2000) }, "x".repeat(2000)],
  ])("F-04 AC-042 a decline accepts %j", (input, note) => {
    expect(validateDecline(input)).toEqual({ ok: true, value: { note } });
  });

  it.each([
    [{ note: "x".repeat(2001) }, "too_long"],
    [{ note: 5 }, "invalid_text"],
  ])("F-04 AC-042 a decline with %j fails: %s", (input, code) => {
    expect(validateDecline(input)).toEqual({
      ok: false,
      error: { code, path: ["note"] },
    });
  });

  it("F-04 AC-042 a decline takes a tighter note limit from the caller", () => {
    expect(validateDecline({ note: "x".repeat(10) }, 10).ok).toBe(true);
    expect(validateDecline({ note: "x".repeat(11) }, 10)).toEqual({
      ok: false,
      error: { code: "too_long", path: ["note"] },
    });
  });
});
