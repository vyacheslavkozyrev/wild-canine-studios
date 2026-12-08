import { describe, expect, it } from "vitest";
import type { HolidayDateDocument } from "@wcs/core";
import {
  createHolidayChanges,
  createMemoryRepositories,
  type Repositories,
} from "../src/index";

const now = new Date("2026-12-07T15:00:00.000Z");
const entry = {
  date: "2026-12-20",
  windows: [
    { startTime: "10:00", endTime: "10:20" },
    { startTime: "10:20", endTime: "10:40" },
    { startTime: "10:40", endTime: "11:00" },
  ],
  deliveryDate: "2026-12-23",
  published: false,
};

async function setup(overrides: (r: Repositories) => Repositories = (r) => r) {
  const base = createMemoryRepositories();
  const tags: (readonly string[])[] = [];
  let made = 0;
  const changes = createHolidayChanges(
    overrides(base),
    (t) => {
      tags.push(t);
    },
    () => (made++ === 0 ? "new-id" : `new-id-${String(made)}`),
  );
  const stored = async (id: string) => {
    const found = await base.holidayDates.get(id);
    if (!found.ok) throw new Error("get");
    return found.value;
  };
  return { base, changes, tags, stored };
}

const withStatus = (
  doc: HolidayDateDocument,
  status: "held" | "booked",
): HolidayDateDocument => ({
  ...doc,
  slots: doc.slots.map((s, i) => (i === 0 ? { ...s, status } : s)),
});

async function added() {
  const s = await setup();
  const result = await s.changes.saveHolidayDate(entry, now);
  if (!result.ok) throw new Error("add");
  s.tags.length = 0;
  return { ...s, doc: result.value };
}

describe("F-12 AC-003 saving a holiday date", () => {
  it("F-12 AC-003 adds a new date as a draft with free slots and revalidates holidays", async () => {
    const { changes, tags, stored } = await setup();
    const result = await changes.saveHolidayDate(entry, now);
    expect(result).toMatchObject({
      ok: true,
      value: { id: "new-id", type: "holidayDate", published: false },
    });
    expect((await stored("new-id"))?.slots).toHaveLength(3);
    expect(tags).toEqual([["holidays"]]);
  });

  it("F-12 AC-003 refuses invalid input and writes nothing", async () => {
    const { changes, tags, stored } = await setup();
    const result = await changes.saveHolidayDate(
      { ...entry, windows: [{ startTime: "10:00", endTime: "09:00" }] },
      now,
    );
    expect(result).toMatchObject({
      ok: false,
      error: { code: "invalid_time" },
    });
    expect(await stored("new-id")).toBeNull();
    expect(tags).toEqual([]);
  });

  it("F-12 AC-003 refuses a second date on the same day", async () => {
    const { changes, tags } = await added();
    const result = await changes.saveHolidayDate(entry, now);
    expect(result).toMatchObject({ ok: false, error: { code: "date_taken" } });
    expect(tags).toEqual([]);
  });

  it("F-12 AC-003 reports not_found for an edit of an unknown id", async () => {
    const { changes, tags } = await setup();
    const result = await changes.saveHolidayDate({ ...entry, id: "nope" }, now);
    expect(result).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(tags).toEqual([]);
  });

  it("F-12 AC-003 refuses an id that is not text", async () => {
    const { changes } = await setup();
    const result = await changes.saveHolidayDate({ ...entry, id: 4 }, now);
    expect(result).toMatchObject({
      ok: false,
      error: { code: "invalid_input" },
    });
  });

  it("F-12 AC-003 reports unavailable when the repository fails", async () => {
    const { changes, tags } = await setup((r) => ({
      ...r,
      holidayDates: {
        ...r.holidayDates,
        list: async () => ({
          ok: false,
          error: { code: "unavailable", documentType: "holidayDate" },
        }),
      },
    }));
    const result = await changes.saveHolidayDate(entry, now);
    expect(result).toMatchObject({ ok: false, error: { code: "unavailable" } });
    expect(tags).toEqual([]);
  });
});

describe("F-12 AC-004 editing a holiday date", () => {
  it("F-12 AC-004 builds a session for a window added when none is held", async () => {
    const { changes, doc, stored } = await added();
    const result = await changes.saveHolidayDate(
      {
        ...entry,
        id: doc.id,
        windows: [...entry.windows, { startTime: "11:00", endTime: "11:20" }],
      },
      now,
    );
    expect(result.ok).toBe(true);
    expect((await stored(doc.id))?.slots).toHaveLength(4);
  });

  it("F-12 AC-004 refuses to change a held window and writes nothing", async () => {
    const { base, changes, doc, tags, stored } = await added();
    await base.holidayDates.put(withStatus(doc, "held"));
    const result = await changes.saveHolidayDate(
      {
        ...entry,
        id: doc.id,
        windows: [
          { startTime: "10:00", endTime: "10:15" },
          ...entry.windows.slice(1),
        ],
      },
      now,
    );
    expect(result).toMatchObject({
      ok: false,
      error: { code: "schedule_locked" },
    });
    expect((await stored(doc.id))?.slots).toHaveLength(3);
    expect(tags).toEqual([]);
  });

  it("F-12 AC-003 AC-004 keeps a held window and a closed session when their windows are saved unchanged, and rebuilds a changed free window", async () => {
    const { base, changes, doc, stored } = await added();
    await base.holidayDates.put({
      ...doc,
      slots: doc.slots.map((s, i) =>
        i === 0
          ? { ...s, status: "held" as const }
          : i === 1
            ? { ...s, status: "closed" as const }
            : s,
      ),
    });
    const result = await changes.saveHolidayDate(
      {
        ...entry,
        id: doc.id,
        deliveryDate: "2026-12-24",
        windows: [
          entry.windows[0],
          entry.windows[1],
          { startTime: "10:40", endTime: "11:30" },
        ],
      },
      now,
    );
    expect(result.ok).toBe(true);
    const saved = await stored(doc.id);
    expect(saved?.deliveryDate).toBe("2026-12-24");
    expect(saved?.slots.map((s) => [s.startTime, s.endTime, s.status])).toEqual(
      [
        ["10:00", "10:20", "held"],
        ["10:20", "10:40", "closed"],
        ["10:40", "11:30", "free"],
      ],
    );
  });

  it("F-12 AC-004 refuses to remove a held window or to move the date, and writes nothing", async () => {
    const { base, changes, doc, tags, stored } = await added();
    await base.holidayDates.put(withStatus(doc, "booked"));
    const removed = await changes.saveHolidayDate(
      { ...entry, id: doc.id, windows: entry.windows.slice(1) },
      now,
    );
    expect(removed).toMatchObject({
      ok: false,
      error: { code: "schedule_locked" },
    });
    const moved = await changes.saveHolidayDate(
      { ...entry, id: doc.id, date: "2026-12-21" },
      now,
    );
    expect(moved).toMatchObject({
      ok: false,
      error: { code: "schedule_locked" },
    });
    expect((await stored(doc.id))?.slots).toHaveLength(3);
    expect(tags).toEqual([]);
  });
});

describe("F-12 AC-005 deleting a holiday date", () => {
  it("F-12 AC-005 deletes a date and revalidates holidays", async () => {
    const { changes, doc, tags, stored } = await added();
    expect(await changes.deleteHolidayDate(doc.id)).toEqual({
      ok: true,
      value: null,
    });
    expect(await stored(doc.id)).toBeNull();
    expect(tags).toEqual([["holidays"]]);
  });

  it("F-12 AC-005 refuses to delete while a slot is booked", async () => {
    const { base, changes, doc, tags, stored } = await added();
    await base.holidayDates.put(withStatus(doc, "booked"));
    const result = await changes.deleteHolidayDate(doc.id);
    expect(result).toMatchObject({
      ok: false,
      error: { code: "has_held_or_booked_slots" },
    });
    expect(await stored(doc.id)).not.toBeNull();
    expect(tags).toEqual([]);
  });

  it("F-12 AC-005 reports not_found for an unknown id", async () => {
    const { changes } = await setup();
    expect(await changes.deleteHolidayDate("nope")).toMatchObject({
      ok: false,
      error: { code: "not_found" },
    });
  });
});

describe("F-12 AC-006 closing and reopening a slot", () => {
  it("F-12 AC-006 closes a free slot and reopens it", async () => {
    const { changes, doc, tags, stored } = await added();
    const closed = await changes.setHolidaySlotClosed(
      doc.id,
      "10:20",
      true,
      now,
    );
    expect(closed.ok).toBe(true);
    expect((await stored(doc.id))?.slots[1]?.status).toBe("closed");
    const reopened = await changes.setHolidaySlotClosed(
      doc.id,
      "10:20",
      false,
      now,
    );
    expect(reopened.ok).toBe(true);
    expect((await stored(doc.id))?.slots[1]?.status).toBe("free");
    expect(tags).toEqual([["holidays"], ["holidays"]]);
  });

  it("F-12 AC-006 refuses to close a held slot and writes nothing", async () => {
    const { base, changes, doc, tags } = await added();
    await base.holidayDates.put(withStatus(doc, "held"));
    const result = await changes.setHolidaySlotClosed(
      doc.id,
      "10:00",
      true,
      now,
    );
    expect(result).toMatchObject({
      ok: false,
      error: { code: "slot_not_closable" },
    });
    expect(tags).toEqual([]);
  });

  it("F-12 AC-006 reports not_found and an unknown start", async () => {
    const { changes, doc } = await added();
    expect(
      await changes.setHolidaySlotClosed("nope", "10:00", true, now),
    ).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(
      await changes.setHolidaySlotClosed(doc.id, "23:59", true, now),
    ).toMatchObject({ ok: false, error: { code: "invalid_time" } });
  });
});

describe("F-12 AC-023 revalidation", () => {
  it("F-12 AC-023 revalidates only the holidays tag", async () => {
    const { tags } = await added().then(async (s) => {
      await s.changes.setHolidaySlotClosed(s.doc.id, "10:00", true, now);
      return s;
    });
    expect(tags).toEqual([["holidays"]]);
  });
});
