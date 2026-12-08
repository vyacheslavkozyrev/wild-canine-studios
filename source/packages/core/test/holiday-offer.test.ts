import { describe, expect, it } from "vitest";
import type { HolidayDate, HolidaySlotStatus } from "../src/entities";
import {
  currentHolidayOffer,
  freeSlotsOfOffer,
  studioToday,
} from "../src/holiday-offer";

function day(
  id: string,
  date: string,
  over: Partial<HolidayDate> = {},
  statuses: HolidaySlotStatus[] = ["free", "free", "free"],
): HolidayDate {
  return {
    id,
    date,
    startTime: "10:00",
    endTime: "11:00",
    slotMinutes: 20,
    deliveryDate: "2026-12-30",
    published: true,
    slots: statuses.map((status, i) => ({
      startTime: `10:${String(i * 20).padStart(2, "0")}`,
      status,
    })),
    ...over,
  };
}

function offerOf(dates: HolidayDate[], now: string) {
  const r = currentHolidayOffer(dates, new Date(now));
  if (!r.ok) throw new Error(r.error.code);
  return r.value;
}

describe("F-12 AC-019 studioToday", () => {
  it.each([
    ["2026-12-08T05:59:59Z", "2026-12-07"],
    ["2026-12-08T06:00:00Z", "2026-12-08"],
    ["2026-07-08T04:59:59Z", "2026-07-07"],
    ["2026-07-08T05:00:00Z", "2026-07-08"],
    ["2026-03-08T07:59:59Z", "2026-03-08"],
    ["2026-11-01T04:59:59Z", "2026-10-31"],
  ])("%s is %s in Chicago", (iso, expected) => {
    const r = studioToday(new Date(iso));
    expect(r).toEqual({ ok: true, value: expected });
  });

  it("F-12 AC-019 rejects an invalid instant", () => {
    expect(studioToday(new Date(Number.NaN)).ok).toBe(false);
  });
});

describe("F-12 AC-019 currentHolidayOffer", () => {
  it("returns null with no dates", () => {
    expect(offerOf([], "2026-12-07T15:00:00Z")).toBeNull();
  });

  it("leaves out drafts and past dates, orders by date, takes the latest delivery", () => {
    const offer = offerOf(
      [
        day("c", "2026-12-20", { deliveryDate: "2026-12-31" }),
        day("draft", "2026-12-13", { published: false }),
        day("past", "2026-12-06"),
        day("a", "2026-12-12", { deliveryDate: "2026-12-22" }),
      ],
      "2026-12-07T15:00:00Z",
    );
    expect(offer?.dates.map((d) => d.id)).toEqual(["a", "c"]);
    expect(offer?.deliveryDate).toBe("2026-12-31");
  });

  it("returns null when every date is a draft or past", () => {
    expect(
      offerOf(
        [day("d", "2026-12-13", { published: false }), day("p", "2026-12-01")],
        "2026-12-07T15:00:00Z",
      ),
    ).toBeNull();
  });

  it("keeps today's date until Chicago midnight, then drops it", () => {
    const dates = [day("t", "2026-12-12")];
    expect(offerOf(dates, "2026-12-13T05:59:59Z")?.dates).toHaveLength(1);
    expect(offerOf(dates, "2026-12-13T06:00:00Z")).toBeNull();
  });

  it("keeps the day across the daylight-saving change", () => {
    const dates = [day("t", "2026-03-08")];
    expect(offerOf(dates, "2026-03-09T04:59:59Z")?.dates).toHaveLength(1);
    expect(offerOf(dates, "2026-03-09T05:00:00Z")).toBeNull();
  });

  it("does not change its input", () => {
    const dates = [day("b", "2026-12-20"), day("a", "2026-12-12")];
    offerOf(dates, "2026-12-07T15:00:00Z");
    expect(dates.map((d) => d.id)).toEqual(["b", "a"]);
  });

  it("returns the error for an invalid instant", () => {
    expect(currentHolidayOffer([], new Date(Number.NaN)).ok).toBe(false);
  });
});

describe("F-12 AC-024 freeSlotsOfOffer", () => {
  const free = (dates: HolidayDate[], now: string) => {
    const offer = offerOf(dates, now);
    if (!offer) throw new Error("no offer");
    const r = freeSlotsOfOffer(offer, new Date(now));
    if (!r.ok) throw new Error(r.error.code);
    return r.value;
  };

  it("lists free slots with start and end, in order", () => {
    expect(free([day("a", "2026-12-12")], "2026-12-07T15:00:00Z")).toEqual([
      {
        id: "a",
        date: "2026-12-12",
        slots: [
          { startTime: "10:00", endTime: "10:20" },
          { startTime: "10:20", endTime: "10:40" },
          { startTime: "10:40", endTime: "11:00" },
        ],
      },
    ]);
  });

  it("leaves out held, booked and closed slots and a date with none", () => {
    const result = free(
      [
        day("a", "2026-12-12", {}, ["held", "free", "booked"]),
        day("b", "2026-12-13", {}, ["closed", "held", "booked"]),
      ],
      "2026-12-07T15:00:00Z",
    );
    expect(result).toEqual([
      {
        id: "a",
        date: "2026-12-12",
        slots: [{ startTime: "10:20", endTime: "10:40" }],
      },
    ]);
  });

  it("leaves out slots that have started, at the exact start too", () => {
    // 10:20 CST on 2026-12-12 is 16:20Z.
    const result = free([day("a", "2026-12-12")], "2026-12-12T16:20:00Z");
    expect(result[0]?.slots).toEqual([
      { startTime: "10:40", endTime: "11:00" },
    ]);
    const before = free([day("a", "2026-12-12")], "2026-12-12T16:19:59Z");
    expect(before[0]?.slots).toHaveLength(2);
  });

  it("omits today's date once every slot started", () => {
    expect(
      free(
        [day("a", "2026-12-12"), day("b", "2026-12-14")],
        "2026-12-12T18:00:00Z",
      ).map((d) => d.id),
    ).toEqual(["b"]);
  });

  it("uses Chicago daylight time for slot starts", () => {
    // 10:00 CDT on 2026-07-11 is 15:00Z.
    const result = free([day("a", "2026-07-11")], "2026-07-11T15:00:00Z");
    expect(result[0]?.slots[0]?.startTime).toBe("10:20");
  });

  it("carries no client data", () => {
    const result = free([day("a", "2026-12-12")], "2026-12-07T15:00:00Z");
    expect(Object.keys(result[0] ?? {}).sort()).toEqual([
      "date",
      "id",
      "slots",
    ]);
  });
});
