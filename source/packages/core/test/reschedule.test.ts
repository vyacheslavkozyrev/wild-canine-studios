import { describe, expect, it } from "vitest";
import type { Booking, HolidayDate, Reschedule } from "../src/entities";
import { rescheduleBooking, type RescheduleInput } from "../src/reschedule";

const HOUR = 3_600_000;
const now = new Date("2026-06-01T15:00:00Z");
const agreed = new Date("2026-06-10T15:00:00Z");
const newTime = new Date("2026-06-20T15:00:00Z");
const fail = (code: string, path: string[]) => ({
  ok: false,
  error: { code, path },
});

const booking = (more: Partial<Booking> = {}): Booking =>
  ({
    id: "b1",
    status: "confirmed",
    agreedTime: agreed,
    deliveryDueDate: "2026-06-17",
    terms: { deliveryDays: 7 },
    reschedules: [],
    ...more,
  }) as Booking;
const past = (reason: Reschedule["reason"], to = agreed): Reschedule => ({
  at: now,
  from: agreed,
  to,
  reason,
});
const changed = (booking: Booking, effects: unknown[] = []) => ({
  ok: true,
  value: { booking, effects },
});
const run = (more: Partial<RescheduleInput> = {}) =>
  rescheduleBooking({
    booking: booking(),
    reason: "client",
    now,
    newTime,
    ...more,
  });
const before = (hours: number) => new Date(agreed.getTime() - hours * HOUR);

describe("F-04 AC-026 rescheduling an any-date booking", () => {
  it("F-04 AC-026 AC-031 sets the time, records the change, recomputes the due date", () => {
    const moved = booking({
      agreedTime: newTime,
      deliveryDueDate: "2026-06-27",
      reschedules: [past("weather", newTime)],
    });
    expect(run({ reason: "weather" })).toEqual(changed(moved));
  });

  it("F-11 AC-003 recomputes the due date with the delivery days of the booking's terms", () => {
    const terms = { ...booking().terms, deliveryDays: 10 };
    const moved = booking({
      terms,
      agreedTime: newTime,
      deliveryDueDate: "2026-06-30",
      reschedules: [past("weather", newTime)],
    });
    expect(run({ booking: booking({ terms }), reason: "weather" })).toEqual(
      changed(moved),
    );
  });

  it("F-04 AC-026 reason client: only at least 48 hours before, and once", () => {
    expect(run({ now: before(48) }).ok).toBe(true);
    expect(run({ now: before(47.99) })).toEqual(
      fail("client_reschedule_too_late", ["reason"]),
    );
    expect(
      run({ booking: booking({ reschedules: [past("client")] }) }),
    ).toEqual(fail("client_reschedule_used", ["reason"]));
  });

  it.each(["weather", "studio"] as const)(
    "F-04 AC-026 reason %s is always allowed and does not count",
    (reason) => {
      const used = [past("client"), past("weather"), past("studio")];
      const late = { reason, now: before(1) };
      expect(run({ ...late, booking: booking({ reschedules: used }) }).ok).toBe(
        true,
      );
      const once = booking({ reschedules: [past(reason)] });
      expect(run({ booking: once }).ok).toBe(true);
    },
  );

  const b = (more: Partial<Booking>) => ({ booking: booking(more) });
  const slot = { holidayDate: {} as HolidayDate, startTime: "10:00" };
  it.each<[Partial<RescheduleInput>, string, string]>([
    [b({ status: "in_editing" }), "transition_not_allowed", "status"],
    [{ newTime: now }, "invalid_time", "newTime"],
    [{ newTime: undefined }, "invalid_time", "newTime"],
    [{ reason: "x" as "client" }, "invalid_input", "reason"],
    [{ now: new Date(NaN) }, "invalid_time", "now"],
    [b({ agreedTime: undefined }), "invalid_time", "agreedTime"],
    [{ newSlot: slot }, "holiday_slot_not_allowed", "newSlot"],
  ])("F-04 AC-026 rejects %j with %s", (more, code, field) => {
    expect(run(more)).toEqual(fail(code, [field]));
  });
});

describe("F-04 AC-026 rescheduling a holiday booking", () => {
  const oldSlot = { holidayDateId: "h1", startTime: "10:00" };
  const holiday = (more: Partial<HolidayDate>): HolidayDate =>
    ({
      id: "h2",
      date: "2026-12-13",
      deliveryDate: "2026-12-21",
      published: true,
      slots: [
        { startTime: "10:00", endTime: "10:20", status: "booked" },
        { startTime: "10:20", endTime: "10:40", status: "free" },
        { startTime: "10:40", endTime: "11:00", status: "closed" },
      ],
      ...more,
    }) as HolidayDate;
  const held = booking({ holidaySlot: oldSlot, agreedTime: agreed });
  const move = (startTime: string, more: Partial<HolidayDate> = {}) =>
    run({
      booking: held,
      reason: "studio",
      newTime: undefined,
      newSlot: { holidayDate: holiday(more), startTime },
    });

  it("F-04 AC-026 AC-031 frees the old slot, books the new one, takes its delivery date", () => {
    const slot = { holidayDateId: "h2", startTime: "10:20" };
    const at = new Date("2026-12-13T16:20:00Z"); // 10:20 CST
    const moved = {
      ...held,
      holidaySlot: slot,
      agreedTime: at,
      deliveryDueDate: "2026-12-21",
      reschedules: [past("studio", at)],
    };
    expect(move("10:20")).toEqual(
      changed(moved, [
        { kind: "freeSlot", ...oldSlot },
        { kind: "holdSlot", ...slot },
        { kind: "bookSlot", ...slot },
      ]),
    );
  });

  it.each([
    ["10:00", {}, "slot_not_free"],
    ["10:30", {}, "invalid_time"],
    ["10:20", { published: false }, "holiday_date_not_published"],
    ["10:20", { date: "2026-05-01" }, "slot_started"],
  ])("F-04 AC-026 rejects slot %s of %j: %s", (time, more, code) => {
    expect(move(time, more)).toEqual(fail(code, ["newSlot", "startTime"]));
  });

  it("F-04 AC-026 rejects a new time without a slot, or with one", () => {
    expect(run({ booking: held, reason: "weather" })).toEqual(
      fail("holiday_slot_required", ["newSlot"]),
    );
    const both = { holidayDate: holiday({}), startTime: "10:20" };
    expect(run({ booking: held, reason: "weather", newSlot: both })).toEqual(
      fail("invalid_input", ["newTime"]),
    );
  });
});
