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
  startTime: "10:00",
  endTime: "11:10",
  deliveryDate: "2026-12-19",
  published: true,
};

function built(changes: Partial<HolidayDateInput> = {}): HolidayDate {
  const result = buildHolidayDate({ ...input, ...changes });
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

const times = (h: HolidayDate) => h.slots.map((s) => s.startTime);

describe("holiday dates", () => {
  it("F-04 AC-017 builds free back-to-back 20-minute slots by default", () => {
    const holiday = built();
    expect(holiday.slotMinutes).toBe(20);
    expect(times(holiday)).toEqual(["10:00", "10:20", "10:40"]);
    expect(holiday.slots.every((s) => s.status === "free")).toBe(true);
  });

  it.each([
    [{ slotMinutes: 30 }, ["10:00", "10:30"]],
    [{ endTime: "11:00" }, ["10:00", "10:20", "10:40"]],
    [{ endTime: "10:19" }, []],
    [
      { startTime: "09:50", endTime: "10:30", slotMinutes: 15 },
      ["09:50", "10:05"],
    ],
    [{ deliveryDate: "2026-12-12" }, ["10:00", "10:20", "10:40"]],
  ] as const)("F-04 AC-017 %j gives slots %j", (changes, expected) => {
    expect(times(built(changes))).toEqual(expected);
  });

  it.each([
    [{ endTime: "10:00" }, "invalid_time", "endTime"],
    [{ endTime: "09:00" }, "invalid_time", "endTime"],
    [{ startTime: "24:00" }, "invalid_time", "startTime"],
    [{ endTime: "11:1" }, "invalid_time", "endTime"],
    [{ date: "2026-02-30" }, "invalid_date", "date"],
    [{ deliveryDate: "2026-12-11" }, "invalid_date", "deliveryDate"],
    [{ deliveryDate: "soon" }, "invalid_date", "deliveryDate"],
    [{ slotMinutes: 0 }, "invalid_count", "slotMinutes"],
    [{ slotMinutes: 12.5 }, "invalid_count", "slotMinutes"],
  ] as const)("F-04 AC-017 rejects %j with %s", (changes, code, field) => {
    expect(buildHolidayDate({ ...input, ...changes })).toEqual({
      ok: false,
      error: { code, path: [field] },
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
    const result = setSlotStatus(built(), "10:20", "closed");
    expect(result.ok && result.value.slots.map((s) => s.status)).toEqual([
      "free",
      "closed",
      "free",
    ]);
  });

  it.each([
    ["10:20", "booked", "slot_change_invalid", ["slots", 1, "status"]],
    ["10:30", "held", "invalid_time", ["startTime"]],
  ] as const)("F-04 AC-018 rejects %s → %s with %s", (time, to, code, path) => {
    expect(setSlotStatus(built(), time, to)).toEqual({
      ok: false,
      error: { code, path },
    });
  });
});

describe("holding a slot", () => {
  // 10:20 on 2026-12-12 in Chicago (CST, UTC−6) is 16:20Z.
  const before = new Date("2026-12-12T16:19:59.999Z");

  it("F-04 AC-019 holds a free slot of a published date before it starts", () => {
    const result = holdSlot(built(), "10:20", before);
    expect(result.ok && result.value.slots.map((s) => s.status)).toEqual([
      "free",
      "held",
      "free",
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

  const held = setSlotStatus(built(), "10:20", "held");
  const heldHoliday = held.ok ? held.value : built();

  it.each([
    ["held", heldHoliday, "10:20", before, "slot_not_free"],
    [
      "closed",
      {
        ...built(),
        slots: built().slots.map((s) => ({ ...s, status: "closed" as const })),
      },
      "10:20",
      before,
      "slot_not_free",
    ],
    [
      "unpublished",
      built({ published: false }),
      "10:20",
      before,
      "holiday_date_not_published",
    ],
    [
      "starting now",
      built(),
      "10:20",
      new Date("2026-12-12T16:20:00.000Z"),
      "slot_started",
    ],
    ["started", built(), "10:00", before, "slot_started"],
    ["missing", built(), "10:30", before, "invalid_time"],
    ["bad now", built(), "10:20", new Date("nope"), "invalid_time"],
  ] as const)(
    "F-04 AC-019 rejects a %s slot",
    (_name, holiday, time, now, code) => {
      const result = holdSlot(holiday, time, now);
      expect(result.ok ? undefined : result.error.code).toBe(code);
    },
  );
});
