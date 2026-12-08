import { describe, expect, it } from "vitest";
import {
  createAdminContentReader,
  createContentReader,
  createHolidayChanges,
  createMemoryRepositories,
  type Repositories,
} from "../src/index";

// 2026-12-07 09:00 in Chicago.
const now = new Date("2026-12-07T15:00:00.000Z");

const minutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const clock = (total: number) =>
  `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

/** One 20-minute window per slot from `startTime` up to `endTime`. */
const windowsBetween = (startTime: string, endTime: string) => {
  const windows: { startTime: string; endTime: string }[] = [];
  for (let at = minutes(startTime); at + 20 <= minutes(endTime); at += 20) {
    windows.push({ startTime: clock(at), endTime: clock(at + 20) });
  }
  return windows;
};

const entry = (
  date: string,
  deliveryDate: string,
  published: boolean,
  startTime = "10:00",
  endTime = "11:00",
) => ({
  date,
  windows: windowsBetween(startTime, endTime),
  deliveryDate,
  published,
});

async function setup() {
  const repositories = createMemoryRepositories();
  let n = 0;
  const changes = createHolidayChanges(
    repositories,
    () => undefined,
    () => `id-${String(++n)}`,
  );
  const add = async (e: ReturnType<typeof entry>) => {
    const r = await changes.saveHolidayDate(e, now);
    if (!r.ok) throw new Error("add");
    return r.value;
  };
  return {
    repositories,
    changes,
    add,
    admin: createAdminContentReader(repositories),
    pub: createContentReader(repositories),
  };
}

const broken = (r: Repositories): Repositories => ({
  ...r,
  holidayDates: {
    ...r.holidayDates,
    list: () => Promise.reject(new Error("down")),
    get: () => Promise.reject(new Error("down")),
  },
});

describe("F-12 admin holiday reader", () => {
  it("F-12 AC-009 lists every date in date order, drafts included", async () => {
    const s = await setup();
    await s.add(entry("2026-12-19", "2026-12-26", true));
    await s.add(entry("2026-12-12", "2026-12-19", false));
    const list = await s.admin.holidayDates();
    expect(list.ok && list.value.map((d) => d.date)).toEqual([
      "2026-12-12",
      "2026-12-19",
    ]);
  });

  it("F-12 AC-009 reads one by id and reports an unknown id as not_found", async () => {
    const s = await setup();
    const doc = await s.add(entry("2026-12-12", "2026-12-19", false));
    const found = await s.admin.holidayDate(doc.id);
    expect(found.ok && found.value.id).toBe(doc.id);
    const missing = await s.admin.holidayDate("nope");
    expect(missing).toEqual({
      ok: false,
      error: { code: "not_found", documentType: "holidayDate" },
    });
  });

  it("F-12 AC-009 reports unreadable dates as unavailable, never throwing", async () => {
    const s = await setup();
    const admin = createAdminContentReader(broken(s.repositories));
    for (const result of [
      await admin.holidayDates(),
      await admin.holidayDate("x"),
    ]) {
      expect(result).toEqual({
        ok: false,
        error: { code: "unavailable", documentType: "holidayDate" },
      });
    }
  });
});

describe("F-12 public holiday reader", () => {
  it("F-12 AC-019 returns the published, not-past dates in order with the latest delivery date", async () => {
    const s = await setup();
    await s.add(entry("2026-12-19", "2026-12-28", true));
    await s.add(entry("2026-12-12", "2026-12-21", true));
    await s.add(entry("2026-12-26", "2026-12-30", false));
    await s.add(entry("2026-12-05", "2026-12-14", true));
    const offer = await s.pub.currentHolidayOffer(now);
    expect(offer.ok && offer.value?.dates.map((d) => d.date)).toEqual([
      "2026-12-12",
      "2026-12-19",
    ]);
    expect(offer.ok && offer.value?.deliveryDate).toBe("2026-12-28");
  });

  it("F-12 AC-019 keeps today's date and drops it the next day", async () => {
    const s = await setup();
    await s.add(entry("2026-12-07", "2026-12-14", true, "16:00", "17:00"));
    const same = await s.pub.currentHolidayOffer(now);
    expect(same.ok && same.value?.dates).toHaveLength(1);
    const next = await s.pub.currentHolidayOffer(
      new Date("2026-12-08T15:00:00.000Z"),
    );
    expect(next).toEqual({ ok: true, value: null });
  });

  it("F-12 AC-019 returns nothing when no date qualifies", async () => {
    const s = await setup();
    await s.add(entry("2026-12-12", "2026-12-19", false));
    expect(await s.pub.currentHolidayOffer(now)).toEqual({
      ok: true,
      value: null,
    });
  });

  it("F-12 AC-019 returns no slot status or client data", async () => {
    const s = await setup();
    await s.add(entry("2026-12-12", "2026-12-19", true));
    const offer = await s.pub.currentHolidayOffer(now);
    expect(
      offer.ok && offer.value && Object.keys(offer.value.dates[0] ?? {}).sort(),
    ).toEqual(["date", "deliveryDate", "id", "windows"]);
  });

  it("F-12 AC-024 returns each date's free slots with start and end, leaving out held, booked, closed and started slots", async () => {
    const s = await setup();
    const doc = await s.add(
      entry("2026-12-12", "2026-12-19", true, "10:00", "11:20"),
    );
    // Slots 10:00, 10:20, 10:40, 11:00.
    await s.changes.setHolidaySlotClosed(doc.id, "10:20", true, now);
    const stored = await s.repositories.holidayDates.get(doc.id);
    if (!stored.ok || stored.value === null) throw new Error("get");
    await s.repositories.holidayDates.put({
      ...stored.value,
      slots: stored.value.slots.map((slot) =>
        slot.startTime === "10:00"
          ? { ...slot, status: "held" as const }
          : slot.startTime === "10:40"
            ? { ...slot, status: "booked" as const }
            : slot,
      ),
    });
    const free = await s.pub.freeHolidaySlots(now);
    expect(free).toEqual({
      ok: true,
      value: [
        {
          id: doc.id,
          date: "2026-12-12",
          slots: [{ startTime: "11:00", endTime: "11:20" }],
        },
      ],
    });
  });

  it("F-12 AC-024 returns sessions of different lengths with their own end times", async () => {
    const s = await setup();
    const doc = await s.add({
      date: "2026-12-12",
      windows: [
        { startTime: "10:00", endTime: "10:20" },
        { startTime: "10:30", endTime: "11:15" },
      ],
      deliveryDate: "2026-12-19",
      published: true,
    });
    expect(await s.pub.freeHolidaySlots(now)).toEqual({
      ok: true,
      value: [
        {
          id: doc.id,
          date: "2026-12-12",
          slots: [
            { startTime: "10:00", endTime: "10:20" },
            { startTime: "10:30", endTime: "11:15" },
          ],
        },
      ],
    });
  });

  it("F-12 AC-024 leaves out a slot already started and a date left with none", async () => {
    const s = await setup();
    await s.add(entry("2026-12-07", "2026-12-14", true, "07:00", "08:00"));
    const later = await s.add(
      entry("2026-12-12", "2026-12-19", true, "08:00", "08:20"),
    );
    const free = await s.pub.freeHolidaySlots(now);
    expect(free.ok && free.value.map((d) => d.id)).toEqual([later.id]);
  });

  it("F-12 AC-024 leaves out a slot that starts at the given time or before", async () => {
    const s = await setup();
    const doc = await s.add(
      entry("2026-12-07", "2026-12-14", true, "08:40", "09:40"),
    );
    // Slots 08:40, 09:00, 09:20; now is 09:00.
    const free = await s.pub.freeHolidaySlots(now);
    expect(free.ok && free.value[0]?.slots).toEqual([
      { startTime: "09:20", endTime: "09:40" },
    ]);
    expect(free.ok && free.value[0]?.id).toBe(doc.id);
  });

  it("F-12 AC-024 returns an empty list without an offer", async () => {
    const s = await setup();
    expect(await s.pub.freeHolidaySlots(now)).toEqual({ ok: true, value: [] });
  });

  it("F-12 AC-019 AC-024 report unreadable dates as unavailable, never throwing", async () => {
    const s = await setup();
    const pub = createContentReader(broken(s.repositories));
    for (const result of [
      await pub.currentHolidayOffer(now),
      await pub.freeHolidaySlots(now),
    ]) {
      expect(result).toEqual({
        ok: false,
        error: { code: "unavailable", documentType: "holidayDate" },
      });
    }
  });
});
