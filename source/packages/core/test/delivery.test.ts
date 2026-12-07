import { describe, expect, it } from "vitest";
import { deliveryDueDate as due, isDeliveryOverdue } from "../src/delivery";
import type { HolidayDate } from "../src/entities";

const terms = { deliveryDays: 7 };
const holiday = { id: "h1", deliveryDate: "2026-12-20" } as HolidayDate;
const slot = { holidayDateId: "h1", startTime: "10:00" };
const at = (iso: string, deliveryDays = 7) => ({
  agreedTime: new Date(iso),
  terms: { deliveryDays },
});
const okv = (value: unknown) => ({ ok: true, value });
const fail = (code: string, path: string[]) => ({
  ok: false,
  error: { code, path },
});

describe("F-04 AC-031 delivery due date", () => {
  it.each([
    ["2026-06-10T03:00:00Z", "2026-06-16"], // 22:00 the day before in Chicago
    ["2026-10-30T15:00:00Z", "2026-11-06"], // across the end of daylight saving
    ["2026-12-28T18:00:00Z", "2027-01-04"], // across the end of the year
  ])("F-04 AC-031 an any-date session at %s is due %s", (time, date) => {
    expect(due(at(time))).toEqual(okv(date));
  });

  it("F-11 AC-003 takes the delivery days from the booking's terms", () => {
    expect(due(at("2026-06-10T17:00:00Z", 10))).toEqual(okv("2026-06-20"));
  });

  it("F-04 AC-031 a holiday session takes the holiday date's delivery date", () => {
    expect(due({ holidaySlot: slot, terms }, holiday)).toEqual(
      okv("2026-12-20"),
    );
  });

  it("F-04 AC-031 rejects a missing or wrong holiday date, time or day count", () => {
    const wrong = fail("invalid_input", ["holidayDate"]);
    const held = { holidaySlot: slot, terms };
    expect(due(held)).toEqual(wrong);
    expect(due(held, { ...holiday, id: "h2" })).toEqual(wrong);
    expect(due({ terms })).toEqual(fail("invalid_time", ["agreedTime"]));
    const bad = fail("invalid_days", ["terms", "deliveryDays"]);
    for (const deliveryDays of [0, -1, 1.5]) {
      expect(due(at("2026-06-10T17:00:00Z", deliveryDays))).toEqual(bad);
    }
  });
});

describe("F-04 AC-032 overdue sessions", () => {
  const booking = { deliveryDueDate: "2026-06-17" };
  const end = new Date("2026-06-18T04:59:59.999Z"); // end of the day, CDT
  const after = new Date(end.getTime() + 1);
  const published = { publishedAt: end };

  it.each([
    ["during the due date", new Date("2026-06-17T20:00:00Z"), undefined, false],
    ["at the end of the due date", end, undefined, false],
    ["after it, gallery not published", after, {}, true],
    ["after it, gallery published", after, published, false],
  ])("F-04 AC-032 %s", (_, now, gallery, overdue) => {
    expect(isDeliveryOverdue(booking, gallery, now)).toEqual(okv(overdue));
  });

  it("F-04 AC-032 rejects a missing due date and an invalid time", () => {
    expect(isDeliveryOverdue({}, undefined, after)).toEqual(
      fail("invalid_date", ["deliveryDueDate"]),
    );
    expect(isDeliveryOverdue(booking, undefined, new Date(NaN))).toEqual(
      fail("invalid_time", ["now"]),
    );
  });
});
