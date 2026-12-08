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
const entry = {
  date: "2026-12-12",
  startTime: "10:00",
  endTime: "11:10",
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
    ["bad start", { startTime: "25:00" }, ["invalid_time", "startTime"]],
    ["bad end", { endTime: "9:5" }, ["invalid_time", "endTime"]],
    ["end equals start", { endTime: "10:00" }, ["invalid_time", "endTime"]],
    ["end before start", { endTime: "09:00" }, ["invalid_time", "endTime"]],
    ["shorter than a slot", { endTime: "10:19" }, ["too_small", "endTime"]],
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

  it("F-12 AC-001 accepts a range of exactly one slot and a delivery on the day", () => {
    expect(
      validateHolidayDateInput({
        ...entry,
        endTime: "10:20",
        deliveryDate: entry.date,
      }).ok,
    ).toBe(true);
  });

  it("F-12 AC-001 checks the stored document", () => {
    const doc = planned(null);
    expect(validateHolidayDateDocument(doc).ok).toBe(true);
    for (const bad of [
      { ...doc, type: "service" },
      { ...doc, slotMinutes: 0 },
      { ...doc, updatedAt: "yesterday" },
      { ...doc, slots: [{ startTime: "10:00", status: "lost" }] },
      { ...doc, endTime: "09:00" },
    ]) {
      expect(validateHolidayDateDocument(bad).ok).toBe(false);
    }
  });
});

describe("saving a holiday date", () => {
  it("F-12 AC-003 builds a new date with free slots, unpublished unless given", () => {
    const doc = planned(null);
    expect(doc).toMatchObject({
      id: "h1",
      type: "holidayDate",
      published: false,
      slotMinutes: 20,
      updatedAt: NOW.toISOString(),
    });
    expect(doc.slots.map((s) => s.startTime)).toEqual([
      "10:00",
      "10:20",
      "10:40",
    ]);
    expect(doc.slots.every((s) => s.status === "free")).toBe(true);
    expect(planned(null, { published: true }).published).toBe(true);
  });

  it.each([
    ["date", { date: "2026-12-13", deliveryDate: "2026-12-20" }, "date"],
    ["start", { startTime: "10:20" }, "startTime"],
    ["end", { endTime: "11:30" }, "endTime"],
  ])(
    "F-12 AC-003 refuses a changed %s while a slot is held",
    (_n, changes, field) => {
      const result = planHolidayDateSave(
        withStatuses("held"),
        { ...entry, ...changes },
        [],
        meta,
      );
      expect(code(result)).toEqual(["schedule_locked", field]);
    },
  );

  it("F-12 AC-003 refuses a changed time while a slot is booked", () => {
    const result = planHolidayDateSave(
      withStatuses("free", "booked"),
      { ...entry, endTime: "11:30" },
      [],
      meta,
    );
    expect(code(result)).toEqual(["schedule_locked", "endTime"]);
  });

  it("F-12 AC-003 keeps a changed delivery date while a slot is held", () => {
    const stored = withStatuses("held", "closed");
    const doc = planned(stored, {
      deliveryDate: "2026-12-22",
      published: true,
    });
    expect(doc.deliveryDate).toBe("2026-12-22");
    expect(doc.slots).toEqual(stored.slots);
  });

  it("F-12 AC-003 rebuilds the slots free when times change and none is held or booked", () => {
    const doc = planned(withStatuses("closed"), { endTime: "11:30" });
    expect(doc.slots.map((s) => [s.startTime, s.status])).toEqual([
      ["10:00", "free"],
      ["10:20", "free"],
      ["10:40", "free"],
      ["11:00", "free"],
    ]);
  });

  it("F-12 AC-003 keeps closed slots when only the delivery date or the day changes", () => {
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
      code(planHolidayDateSave(null, { ...entry, endTime: "10:00" }, [], meta)),
    ).toEqual(["invalid_time", "endTime"]);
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

  it("F-12 AC-006 closes a free slot and reopens a closed one", () => {
    const closed = closeSlot(doc, "10:00", NOW);
    if (!closed.ok) throw new Error(closed.error.code);
    expect(closed.value.slots[0]?.status).toBe("closed");
    expect(closed.value.type).toBe("holidayDate");
    const reopened = reopenSlot(closed.value, "10:00", NOW);
    expect(reopened.ok && reopened.value.slots[0]?.status).toBe("free");
  });

  it.each([["10:20"], ["10:40"]])(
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
    for (const start of ["10:00", "10:20", "10:40"]) {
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
