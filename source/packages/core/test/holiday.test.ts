import { describe, expect, it } from "vitest";
import type { HolidayDate, HolidaySlotStatus } from "../src/entities";
import {
  buildHolidayDate,
  changeSlotStatus,
  holdSlot,
  setSlotStatus,
  type HolidayDateInput,
} from "../src/holiday";

const input: HolidayDateInput = {
  id: "h1",
  date: "2026-12-12",
  windows: [
    { startTime: "10:00", endTime: "10:30" },
    { startTime: "11:00", endTime: "11:45" },
  ],
  deliveryDate: "2026-12-19",
  published: true,
};

function built(changes: Partial<HolidayDateInput> = {}): HolidayDate {
  const result = buildHolidayDate({ ...input, ...changes });
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

const times = (h: HolidayDate) =>
  h.slots.map((s) => `${s.startTime}-${s.endTime}`);
const w = (startTime: string, endTime: string) => ({ startTime, endTime });

describe("holiday dates", () => {
  it("F-04 AC-017 builds one free session per window, each as long as its window", () => {
    const holiday = built();
    expect(times(holiday)).toEqual(["10:00-10:30", "11:00-11:45"]);
    expect(holiday.slots.every((s) => s.status === "free")).toBe(true);
    expect(holiday).toEqual({
      id: "h1",
      date: "2026-12-12",
      deliveryDate: "2026-12-19",
      published: true,
      slots: holiday.slots,
    });
  });

  it.each([
    [[w("10:00", "10:20")], ["10:00-10:20"]],
    [
      [w("11:00", "11:45"), w("10:00", "10:30")],
      ["10:00-10:30", "11:00-11:45"],
    ],
    [
      [w("10:00", "10:30"), w("10:30", "11:00")],
      ["10:00-10:30", "10:30-11:00"],
    ],
  ])(
    "F-04 AC-017 windows %j give sessions %j in time order",
    (windows, expected) => {
      expect(times(built({ windows }))).toEqual(expected);
    },
  );

  it("F-04 AC-017 accepts a delivery on the day", () => {
    expect(built({ deliveryDate: "2026-12-12" }).slots).toHaveLength(2);
  });

  it.each([
    [
      { windows: [w("10:00", "10:00")] },
      "invalid_time",
      ["windows", 0, "endTime"],
    ],
    [
      { windows: [w("10:00", "10:30"), w("12:00", "11:00")] },
      "invalid_time",
      ["windows", 1, "endTime"],
    ],
    [
      { windows: [w("24:00", "25:00")] },
      "invalid_time",
      ["windows", 0, "startTime"],
    ],
    [
      { windows: [w("10:00", "11:1")] },
      "invalid_time",
      ["windows", 0, "endTime"],
    ],
    [
      { windows: [w("10:00", "11:00"), w("10:59", "12:00")] },
      "invalid_time",
      ["windows", 1, "startTime"],
    ],
    [
      { windows: [w("10:59", "12:00"), w("10:00", "11:00")] },
      "invalid_time",
      ["windows", 0, "startTime"],
    ],
    [{ windows: [] }, "required", ["windows"]],
    [{ date: "2026-02-30" }, "invalid_date", ["date"]],
    [{ deliveryDate: "2026-12-11" }, "invalid_date", ["deliveryDate"]],
    [{ deliveryDate: "soon" }, "invalid_date", ["deliveryDate"]],
  ] as const)("F-04 AC-017 rejects %j with %s", (changes, code, path) => {
    expect(buildHolidayDate({ ...input, ...changes })).toEqual({
      ok: false,
      error: { code, path },
    });
  });
});

const STATUSES: HolidaySlotStatus[] = ["free", "held", "booked", "closed"];
const ALLOWED = [
  "free>held",
  "held>booked",
  "held>free",
  "booked>free",
  "free>closed",
  "closed>free",
];

describe("slot changes", () => {
  it.each(
    STATUSES.flatMap((from) => STATUSES.map((to) => [from, to] as const)),
  )("F-04 AC-018 %s → %s is allowed only when listed", (from, to) => {
    expect(changeSlotStatus(from, to)).toEqual(
      ALLOWED.includes(`${from}>${to}`)
        ? { ok: true, value: to }
        : {
            ok: false,
            error: { code: "slot_change_invalid", path: ["status"] },
          },
    );
  });

  it("F-04 AC-018 changes only the named slot", () => {
    const result = setSlotStatus(built(), "11:00", "closed");
    expect(result.ok && result.value.slots.map((s) => s.status)).toEqual([
      "free",
      "closed",
    ]);
  });

  it.each([
    ["11:00", "booked", "slot_change_invalid", ["slots", 1, "status"]],
    ["10:30", "held", "invalid_time", ["startTime"]],
  ] as const)("F-04 AC-018 rejects %s → %s with %s", (time, to, code, path) => {
    expect(setSlotStatus(built(), time, to)).toEqual({
      ok: false,
      error: { code, path },
    });
  });
});

describe("holding a slot", () => {
  // 11:00 on 2026-12-12 in Chicago (CST, UTC−6) is 17:00Z.
  const before = new Date("2026-12-12T16:59:59.999Z");

  it("F-04 AC-019 holds a free slot of a published date before it starts", () => {
    const result = holdSlot(built(), "11:00", before);
    expect(result.ok && result.value.slots.map((s) => s.status)).toEqual([
      "free",
      "held",
    ]);
  });

  it("F-04 AC-019 uses Chicago daylight time in summer", () => {
    // 10:00 CDT (UTC−5) is 15:00Z.
    const summer = built({ date: "2026-07-04", deliveryDate: "2026-07-11" });
    expect(
      holdSlot(summer, "10:00", new Date("2026-07-04T14:59:00.000Z")).ok,
    ).toBe(true);
    expect(
      holdSlot(summer, "10:00", new Date("2026-07-04T15:00:00.000Z")),
    ).toEqual({
      ok: false,
      error: { code: "slot_started", path: ["startTime"] },
    });
  });

  const held = setSlotStatus(built(), "11:00", "held");
  const heldHoliday = held.ok ? held.value : built();

  it.each([
    ["held", heldHoliday, "11:00", before, "slot_not_free"],
    [
      "closed",
      {
        ...built(),
        slots: built().slots.map((s) => ({ ...s, status: "closed" as const })),
      },
      "11:00",
      before,
      "slot_not_free",
    ],
    [
      "unpublished",
      built({ published: false }),
      "11:00",
      before,
      "holiday_date_not_published",
    ],
    [
      "starting now",
      built(),
      "11:00",
      new Date("2026-12-12T17:00:00.000Z"),
      "slot_started",
    ],
    ["started", built(), "10:00", before, "slot_started"],
    ["missing", built(), "10:15", before, "invalid_time"],
    ["bad now", built(), "11:00", new Date("nope"), "invalid_time"],
  ] as const)(
    "F-04 AC-019 rejects a %s slot",
    (_name, holiday, time, now, code) => {
      const result = holdSlot(holiday, time, now);
      expect(result.ok ? undefined : result.error.code).toBe(code);
    },
  );
});
