import { describe, expect, it } from "vitest";
import type { HolidayDate } from "../src/entities";
import {
  canUnpublishOrDelete,
  closeSlot,
  planHolidayDateSave,
  reopenSlot,
  validateHolidayDateDocument,
  validateHolidayDateInput,
  type HolidayDateDocument,
} from "../src/holiday-documents";

const NOW = new Date("2026-12-07T15:00:00Z");
const w = (startTime: string, endTime: string) => ({ startTime, endTime });
const entry = {
  date: "2026-12-12",
  windows: [w("10:00", "10:30"), w("11:00", "11:45"), w("13:00", "13:20")],
  deliveryDate: "2026-12-19",
  published: false,
};
const meta = { id: "h1", now: NOW };

function planned(
  stored: HolidayDateDocument | null,
  changes: Record<string, unknown> = {},
  others: readonly HolidayDate[] = [],
) {
  const result = planHolidayDateSave(
    stored,
    { ...entry, ...changes },
    others,
    meta,
  );
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

function withStatuses(...statuses: string[]): HolidayDateDocument {
  const base = planned(null);
  return {
    ...base,
    slots: base.slots.map((s, i) => ({
      ...s,
      status: (statuses[i] ?? "free") as HolidayDate["slots"][number]["status"],
    })),
  };
}

function code(result: ReturnType<typeof planHolidayDateSave>) {
  return result.ok ? "ok" : [result.error.code, ...(result.error.path ?? [])];
}

describe("holiday date input", () => {
  it.each([
    ["impossible date", { date: "2026-02-30" }, ["invalid_date", "date"]],
    ["bad date text", { date: "12/12/2026" }, ["invalid_date", "date"]],
    [
      "bad start",
      { windows: [w("25:00", "11:00")] },
      ["invalid_time", "windows", 0, "startTime"],
    ],
    [
      "bad end of the second window",
      { windows: [w("10:00", "10:30"), w("11:00", "9:5")] },
      ["invalid_time", "windows", 1, "endTime"],
    ],
    [
      "end equals start",
      { windows: [w("10:00", "10:00")] },
      ["invalid_time", "windows", 0, "endTime"],
    ],
    [
      "end before start",
      { windows: [w("10:00", "09:00")] },
      ["invalid_time", "windows", 0, "endTime"],
    ],
    [
      "overlapping windows",
      { windows: [w("10:00", "11:00"), w("10:30", "11:30")] },
      ["invalid_time", "windows", 1, "startTime"],
    ],
    ["no window", { windows: [] }, ["required", "windows"]],
    ["windows missing", { windows: undefined }, ["required", "windows"]],
    ["windows not a list", { windows: "10:00" }, ["invalid_input", "windows"]],
    [
      "window without end",
      { windows: [{ startTime: "10:00" }] },
      ["required", "windows", 0, "endTime"],
    ],
    [
      "delivery before date",
      { deliveryDate: "2026-12-11" },
      ["invalid_date", "deliveryDate"],
    ],
    [
      "bad delivery",
      { deliveryDate: "nope" },
      ["invalid_date", "deliveryDate"],
    ],
    ["missing date", { date: undefined }, ["required", "date"]],
    [
      "published not boolean",
      { published: "yes" },
      ["invalid_input", "published"],
    ],
  ])(
    "F-12 AC-001 rejects %s with a path and a code",
    (_name, changes, expected) => {
      const result = validateHolidayDateInput({ ...entry, ...changes });
      expect(
        result.ok ? "ok" : [result.error.code, ...(result.error.path ?? [])],
      ).toEqual(expected);
    },
  );

  it("F-12 AC-001 never puts the value in the error", () => {
    const result = validateHolidayDateInput({ ...entry, date: "secret-value" });
    expect(JSON.stringify(result)).not.toContain("secret-value");
  });

  it("F-12 AC-001 accepts touching windows, one short window and a delivery on the day", () => {
    expect(
      validateHolidayDateInput({
        ...entry,
        windows: [w("10:00", "10:05"), w("10:05", "10:10")],
        deliveryDate: entry.date,
      }).ok,
    ).toBe(true);
    expect(
      validateHolidayDateInput({ ...entry, windows: [w("10:00", "10:01")] }).ok,
    ).toBe(true);
  });

  it("F-12 AC-001 checks the stored document", () => {
    const doc = planned(null);
    expect(validateHolidayDateDocument(doc).ok).toBe(true);
    for (const bad of [
      { ...doc, type: "service" },
      { ...doc, updatedAt: "yesterday" },
      {
        ...doc,
        slots: [{ startTime: "10:00", endTime: "10:30", status: "lost" }],
      },
      {
        ...doc,
        slots: [{ startTime: "10:00", endTime: "09:00", status: "free" }],
      },
      { ...doc, slots: [{ startTime: "10:00", status: "free" }] },
      { ...doc, deliveryDate: "2026-12-01" },
    ]) {
      expect(validateHolidayDateDocument(bad).ok).toBe(false);
    }
  });
});

describe("reading a date saved in the old shape", () => {
  const old = {
    id: "h1",
    type: "holidayDate",
    date: "2026-12-12",
    deliveryDate: "2026-12-19",
    published: true,
    startTime: "10:00",
    endTime: "11:30",
    slotMinutes: 30,
    slots: [
      { startTime: "10:00", status: "booked" },
      { startTime: "10:30", status: "free" },
      { startTime: "11:00", status: "closed" },
    ],
    updatedAt: "2026-12-07T15:00:00.000Z",
  };

  it("F-12 AC-001 returns the old shape as sessions with an end time", () => {
    const result = validateHolidayDateDocument(old);
    expect(result).toEqual({
      ok: true,
      value: {
        id: "h1",
        type: "holidayDate",
        version: 0,
        date: "2026-12-12",
        deliveryDate: "2026-12-19",
        published: true,
        slots: [
          { startTime: "10:00", endTime: "10:30", status: "booked" },
          { startTime: "10:30", endTime: "11:00", status: "free" },
          { startTime: "11:00", endTime: "11:30", status: "closed" },
        ],
        updatedAt: "2026-12-07T15:00:00.000Z",
      },
    });
  });

  it("F-12 AC-002 leaves the new shape unchanged", () => {
    const doc = planned(null);
    expect(validateHolidayDateDocument(doc)).toEqual({ ok: true, value: doc });
  });

  it.each([
    ["a bad time", { startTime: "25:00" }],
    ["an end before the start", { endTime: "09:00" }],
    ["a slot length of zero", { slotMinutes: 0 }],
    ["a field not in the old shape", { extra: 1 }],
    ["a slot past the end", { endTime: "11:15" }],
    ["a bad status", { slots: [{ startTime: "10:00", status: "lost" }] }],
    [
      "a slot with an end time",
      { slots: [{ startTime: "10:00", endTime: "10:30", status: "free" }] },
    ],
    ["a bad delivery date", { deliveryDate: "2026-12-01" }],
  ])("F-12 AC-002 refuses an old shape with %s", (_name, changes) => {
    expect(validateHolidayDateDocument({ ...old, ...changes }).ok).toBe(false);
  });
});

describe("saving a holiday date", () => {
  it("F-12 AC-003 builds a new date with one free session per window, unpublished unless given", () => {
    const doc = planned(null);
    expect(doc).toMatchObject({
      id: "h1",
      type: "holidayDate",
      published: false,
      updatedAt: NOW.toISOString(),
    });
    expect(doc).not.toHaveProperty("startTime");
    expect(doc).not.toHaveProperty("slotMinutes");
    expect(doc.slots.map((s) => [s.startTime, s.endTime])).toEqual([
      ["10:00", "10:30"],
      ["11:00", "11:45"],
      ["13:00", "13:20"],
    ]);
    expect(doc.slots.every((s) => s.status === "free")).toBe(true);
    expect(planned(null, { published: true }).published).toBe(true);
  });

  it("F-12 AC-003 puts the sessions in time order", () => {
    const doc = planned(null, {
      windows: [w("13:00", "13:20"), w("10:00", "10:30")],
    });
    expect(doc.slots.map((s) => s.startTime)).toEqual(["10:00", "13:00"]);
  });

  it("F-12 AC-003 refuses a changed date while a session is held or booked", () => {
    for (const statuses of [["held"], ["free", "booked"]]) {
      const result = planHolidayDateSave(
        withStatuses(...statuses),
        { ...entry, date: "2026-12-13", deliveryDate: "2026-12-20" },
        [],
        meta,
      );
      expect(code(result)).toEqual(["schedule_locked", "date"]);
    }
  });

  it.each([
    [
      "held",
      ["held"],
      { windows: [w("10:00", "10:45"), ...entry.windows.slice(1)] },
      ["windows", 0, "endTime"],
    ],
    [
      "booked",
      ["free", "booked"],
      { windows: [entry.windows[0], w("11:00", "12:00"), entry.windows[2]] },
      ["windows", 1, "endTime"],
    ],
    [
      "held, removed",
      ["held"],
      { windows: entry.windows.slice(1) },
      ["windows"],
    ],
    [
      "booked, start moved",
      ["free", "booked"],
      { windows: [entry.windows[0], w("11:05", "11:45"), entry.windows[2]] },
      ["windows"],
    ],
  ])(
    "F-12 AC-003 refuses to change or remove a window whose session is %s",
    (_n, statuses, changes, path) => {
      const result = planHolidayDateSave(
        withStatuses(...statuses),
        { ...entry, ...changes },
        [],
        meta,
      );
      expect(code(result)).toEqual(["schedule_locked", ...path]);
    },
  );

  it("F-12 AC-003 keeps a changed delivery date and edits the other windows while a session is held", () => {
    const stored = withStatuses("held", "closed");
    const doc = planned(stored, {
      deliveryDate: "2026-12-22",
      published: true,
      windows: [w("10:00", "10:30"), w("14:00", "14:30")],
    });
    expect(doc.deliveryDate).toBe("2026-12-22");
    expect(doc.slots).toEqual([
      stored.slots[0],
      { startTime: "14:00", endTime: "14:30", status: "free" },
    ]);
  });

  it("F-12 AC-003 rebuilds only the changed window, free, and keeps the others as they are", () => {
    const stored = withStatuses("closed", "closed", "closed");
    const doc = planned(stored, {
      windows: [entry.windows[0], w("11:00", "12:00"), entry.windows[2]],
    });
    expect(doc.slots.map((s) => [s.startTime, s.endTime, s.status])).toEqual([
      ["10:00", "10:30", "closed"],
      ["11:00", "12:00", "free"],
      ["13:00", "13:20", "closed"],
    ]);
  });

  it("F-12 AC-003 adds a new window free and removes an unlocked one", () => {
    const stored = withStatuses("closed");
    const doc = planned(stored, {
      windows: [entry.windows[0], w("15:00", "15:30")],
    });
    expect(doc.slots.map((s) => [s.startTime, s.status])).toEqual([
      ["10:00", "closed"],
      ["15:00", "free"],
    ]);
  });

  it("F-12 AC-003 keeps closed sessions when only the delivery date or the day changes", () => {
    const stored = withStatuses("closed");
    expect(planned(stored, { deliveryDate: "2026-12-21" }).slots).toEqual(
      stored.slots,
    );
    expect(
      planned(stored, { date: "2026-12-14", deliveryDate: "2026-12-21" }).slots,
    ).toEqual(stored.slots);
  });

  it("F-12 AC-003 refuses an invalid input and writes no document", () => {
    expect(
      code(
        planHolidayDateSave(
          null,
          { ...entry, windows: [w("10:00", "10:00")] },
          [],
          meta,
        ),
      ),
    ).toEqual(["invalid_time", "windows", 0, "endTime"]);
  });

  it("F-12 AC-005 refuses another date on the same day", () => {
    const other = { ...planned(null), id: "h2" };
    expect(code(planHolidayDateSave(null, entry, [other], meta))).toEqual([
      "date_taken",
      "date",
    ]);
    expect(
      code(planHolidayDateSave(withStatuses(), entry, [other], meta)),
    ).toEqual(["date_taken", "date"]);
  });

  it("F-12 AC-005 does not count the date itself, and saves a past date", () => {
    const stored = planned(null);
    expect(planned(stored, {}, [stored]).id).toBe("h1");
    expect(
      planned(null, { date: "2020-01-02", deliveryDate: "2020-01-09" }).date,
    ).toBe("2020-01-02");
  });
});

describe("unpublishing and deleting", () => {
  it.each([
    [["free", "closed"], true],
    [["held"], false],
    [["free", "booked"], false],
  ])(
    "F-12 AC-004 slots %j may be unpublished or deleted: %s",
    (statuses, allowed) => {
      const doc = withStatuses(...statuses);
      const result = canUnpublishOrDelete(doc);
      expect(result.ok).toBe(allowed);
      if (!result.ok)
        expect(result.error.code).toBe("has_held_or_booked_slots");
    },
  );

  it("F-12 AC-004 refuses to unpublish a date with a held slot, and allows it with none", () => {
    const held = { ...withStatuses("held"), published: true };
    expect(code(planHolidayDateSave(held, entry, [], meta))).toEqual([
      "has_held_or_booked_slots",
      "published",
    ]);
    const free = { ...withStatuses("closed"), published: true };
    expect(planned(free).published).toBe(false);
  });
});

describe("closing and reopening a slot", () => {
  const doc = withStatuses("free", "held", "booked");
  const starts = ["10:00", "11:00", "13:00"];

  it("F-12 AC-006 closes a free slot and reopens a closed one", () => {
    const closed = closeSlot(doc, "10:00", NOW);
    if (!closed.ok) throw new Error(closed.error.code);
    expect(closed.value.slots[0]?.status).toBe("closed");
    expect(closed.value.type).toBe("holidayDate");
    const reopened = reopenSlot(closed.value, "10:00", NOW);
    expect(reopened.ok && reopened.value.slots[0]?.status).toBe("free");
  });

  it.each([["11:00"], ["13:00"]])(
    "F-12 AC-006 refuses to close the held or booked slot %s",
    (start) => {
      const result = closeSlot(doc, start, NOW);
      expect(result.ok ? "ok" : result.error.code).toBe("slot_not_closable");
    },
  );

  it("F-12 AC-006 refuses to close a closed slot and to reopen a free, held or booked one", () => {
    const closedDoc = withStatuses("closed");
    expect(code(closeSlot(closedDoc, "10:00", NOW))[0]).toBe(
      "slot_change_invalid",
    );
    for (const start of starts) {
      expect(code(reopenSlot(doc, start, NOW))[0]).toBe("slot_change_invalid");
    }
  });

  it("F-12 AC-006 refuses an unknown start time", () => {
    expect(code(closeSlot(doc, "10:05", NOW))).toEqual([
      "invalid_time",
      "startTime",
    ]);
    expect(code(reopenSlot(doc, "10:05", NOW))).toEqual([
      "invalid_time",
      "startTime",
    ]);
  });
});
