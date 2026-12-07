import { describe, expect, it } from "vitest";
import type { Booking, HolidayDate, Release } from "../src/entities";
import {
  changeBooking as change,
  requestEffects,
  type BookingChangeInput,
} from "../src/booking-transitions";
import type { BookingActor, BookingEvent } from "../src/booking-state";

const now = new Date("2026-06-01T15:00:00Z");
const later = new Date("2026-06-10T15:00:00Z");
const slotRef = { holidayDateId: "h1", startTime: "10:00" };
const slot = (kind: string) => ({ kind, ...slotRef });
const refund = { kind: "refundDeposit", paymentId: "p1", amountCents: 2000 };
const fail = (code: string, path: unknown[]) => ({
  ok: false,
  error: { code, path },
});

const booking = (more: Partial<Booking> = {}): Booking => ({
  id: "b1",
  client: { name: "Cy Dee", email: "cy@example.com", phone: "555" },
  pets: [{ name: "Rex", breed: "Lab", age: "3" }],
  childrenFirstNames: [],
  otherAdults: [{ name: "Ann Lee", email: "ann@example.com" }],
  location: "Park",
  preferredTimes: [later],
  serviceId: "s1",
  terms: {
    serviceId: "s1",
    name: { en: "Standard", es: "Estándar" },
    sessionMinutes: 60,
    photoCount: 15,
    priceCents: 20000,
    depositCents: 2000,
    extraPhotoCents: 1000,
    referralDiscountPercent: 10,
    deliveryDays: 7,
  },
  language: "en",
  status: "requested",
  reschedules: [],
  ...more,
});
const holiday = { id: "h1", date: "2026-12-12" } as HolidayDate;
const clientRelease = {
  bookingId: "b1",
  signer: { name: "Cy Dee", email: "cy@example.com", role: "client" },
} as Release;

const approve = (more: Partial<BookingChangeInput> = {}) =>
  change({
    booking: booking(),
    event: "approve",
    actor: "photographer",
    now,
    settings: { depositWaitHours: 48 },
    releases: [clientRelease],
    agreedTime: later,
    ...more,
  });

describe("F-04 AC-022 approve", () => {
  it("F-04 AC-022 sets the agreed time and the deadline at approval + wait, even with another adult unsigned", () => {
    const result = approve();
    expect(result.ok && result.value).toEqual({
      booking: {
        ...booking(),
        status: "awaiting_deposit",
        agreedTime: later,
        depositDeadline: new Date("2026-06-03T15:00:00Z"),
      },
      effects: [],
    });
  });

  it("F-04 AC-022 a holiday booking's agreed time is the held slot's time", () => {
    const b = booking({ holidaySlot: slotRef });
    const result = approve({ booking: b, holidayDate: holiday });
    expect(result.ok && result.value.booking.agreedTime).toEqual(
      new Date("2026-12-12T16:00:00Z"),
    );
  });

  const onHoliday = (date: Partial<HolidayDate>) => ({
    booking: booking({ holidaySlot: slotRef }),
    holidayDate: { ...holiday, ...date },
  });
  const badTime = (field: string) => fail("invalid_time", [field]);
  it.each<[Partial<BookingChangeInput>, unknown]>([
    [{ releases: [] }, fail("client_release_missing", ["releases"])],
    [{ agreedTime: undefined }, badTime("agreedTime")],
    [{ agreedTime: new Date("2026-05-01") }, badTime("agreedTime")],
    [onHoliday({ date: "2026-02-30" }), fail("invalid_date", ["holidayDate"])],
    [{ agreedTime: now }, badTime("agreedTime")],
    [{ now: new Date(Number.NaN) }, badTime("now")],
    [onHoliday({ date: "2026-05-01" }), badTime("holidaySlot")],
    [onHoliday({ id: "h2" }), fail("invalid_input", ["holidayDate"])],
    [
      { settings: { depositWaitHours: 1.5 } },
      fail("invalid_hours", ["settings", "depositWaitHours"]),
    ],
  ])("F-04 AC-022 rejects case %#", (more, failure) => {
    expect(approve(more)).toEqual(failure);
  });
});

const awaiting = booking({
  status: "awaiting_deposit",
  holidaySlot: slotRef,
  depositDeadline: new Date("2026-06-03T15:00:00Z"),
});
const expire = (at: string, b = awaiting) =>
  change({ booking: b, event: "expire", actor: "system", now: new Date(at) });

describe("F-04 AC-023 expire", () => {
  it("F-04 AC-023 is rejected before the deadline or without one", () => {
    const deadlineFail = fail("deposit_deadline_not_reached", [
      "depositDeadline",
    ]);
    expect(expire("2026-06-03T14:59:59.999Z")).toEqual(deadlineFail);
    const noDeadline = { ...awaiting, depositDeadline: undefined };
    expect(expire("2026-06-04T00:00:00Z", noDeadline)).toEqual(deadlineFail);
  });

  it.each(["2026-06-03T15:00:00Z", "2026-06-04T00:00:00Z"])(
    "F-04 AC-023 declines at or after the deadline (%s) and frees the slot",
    (at) => {
      const result = expire(at);
      expect(result.ok && result.value.booking.status).toBe("declined");
      expect(result.ok && result.value.effects).toEqual([slot("freeSlot")]);
    },
  );
});

const confirmed = booking({
  status: "confirmed",
  holidaySlot: slotRef,
  depositPaymentId: "p1",
});
const open = booking({ status: "gallery_open" });
const referred = {
  ...open,
  referral: { referrerId: "x1", discountPercent: 10 },
};
const run = (
  b: Booking,
  event: BookingEvent,
  actor: BookingActor,
  depositPayment?: { id: string; amountCents: number },
) => change({ booking: b, event, actor, now, depositPayment });
const p1 = { id: "p1", amountCents: 2000 };
const freed = [slot("freeSlot")];
const share = [{ kind: "earnReferralShare", referrerId: "x1" }];
const unslotted = { ...confirmed, holidaySlot: undefined };

describe("F-04 AC-024 effects", () => {
  it("F-04 AC-024 a holiday request holds its slot; another request holds none", () => {
    expect(requestEffects(awaiting)).toEqual([slot("holdSlot")]);
    expect(requestEffects(booking())).toEqual([]);
  });

  it.each([
    [awaiting, "depositPaid", "payment", [slot("bookSlot")]],
    [awaiting, "decline", "photographer", freed],
    [confirmed, "cancelByClient", "photographer", freed],
    [unslotted, "cancelByClient", "photographer", []],
    [confirmed, "cancelByStudio", "photographer", [...freed, refund]],
    [referred, "balancePaid", "payment", share],
    [open, "balancePaid", "payment", []],
  ] as const)("F-04 AC-024 %#: %s + %s", (b, event, actor, effects) => {
    const result = run(b, event, actor, p1);
    expect(result.ok && result.value.effects).toEqual(effects);
  });

  it("F-04 AC-024 a paid deposit records its payment on the booking", () => {
    const result = run(awaiting, "depositPaid", "payment", { ...p1, id: "p9" });
    expect(result.ok && result.value.booking).toMatchObject({
      status: "confirmed",
      depositPaymentId: "p9",
    });
    const missing = run(awaiting, "depositPaid", "payment");
    expect(missing).toEqual(fail("invalid_input", ["depositPayment"]));
  });

  it("F-04 AC-024 cancelByStudio needs the booking's own deposit payment", () => {
    const other = run(confirmed, "cancelByStudio", "photographer", {
      ...p1,
      id: "other",
    });
    expect(other).toEqual(fail("invalid_input", ["depositPayment"]));
  });

  it("F-04 AC-024 a change the table rejects runs no guard and no effect", () => {
    expect(run(confirmed, "decline", "photographer")).toEqual({
      ok: false,
      error: { code: "transition_not_allowed" },
    });
  });
});

describe("F-04 AC-025 late deposit", () => {
  it("F-04 AC-025 a deposit for a declined booking keeps its state and is owed back", () => {
    const b = booking({ status: "declined", holidaySlot: slotRef });
    const owed = { ok: true, value: { booking: b, effects: [refund] } };
    expect(run(b, "depositPaid", "payment", p1)).toEqual(owed);
    const kept = booking({ status: "expired", depositPaymentId: "p1" });
    expect(run(kept, "depositPaid", "payment", p1)).toEqual({
      ok: false,
      error: { code: "transition_not_allowed" },
    });
  });
});
