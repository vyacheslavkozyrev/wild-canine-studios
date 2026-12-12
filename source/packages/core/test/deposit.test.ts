import { describe, expect, it } from "vitest";
import {
  classifyDepositPayment,
  depositCheckout,
  payPageState,
} from "../src/deposit";
import { validateCancellation } from "../src/schemas/approval";
import type { Booking, BookingStatus } from "../src/entities";

const terms = { depositCents: 2000 } as Booking["terms"];
const booking = (status: BookingStatus, deadline?: Date) =>
  ({ status, terms, depositDeadline: deadline }) as Booking;
const deadline = new Date("2026-06-10T15:00:00Z");

describe("F-16 AC-012 AC-037 depositCheckout", () => {
  it("asks for the deposit of the booking's terms in USD cents", () => {
    expect(depositCheckout({ terms })).toEqual({
      ok: true,
      value: { amountCents: 2000, currency: "usd" },
    });
  });
  it.each([0, -5, 20.5, Number.NaN])("refuses a deposit of %s", (cents) => {
    const result = depositCheckout({
      terms: { depositCents: cents } as Booking["terms"],
    });
    expect(result.ok).toBe(false);
  });
});

describe("F-16 AC-020 AC-023 classifyDepositPayment", () => {
  const cases: [BookingStatus, number, string][] = [
    ["awaiting_deposit", 2000, "confirm"],
    ["awaiting_deposit", 1999, "amount_mismatch"],
    ["awaiting_deposit", 2001, "amount_mismatch"],
    ["expired", 2000, "refund"],
    ["declined", 2000, "refund"],
    ["cancelled_by_client", 2000, "refund"],
    ["cancelled_by_studio", 2000, "refund"],
    ["requested", 2000, "ignore"],
    ["confirmed", 2000, "ignore"],
    ["in_editing", 2000, "ignore"],
    ["gallery_open", 2000, "ignore"],
    ["delivered", 2000, "ignore"],
    ["closed", 2000, "ignore"],
  ];
  it.each(cases)("%s paid %i is %s", (status, amountCents, kind) => {
    expect(classifyDepositPayment(booking(status), { amountCents }).kind).toBe(
      kind,
    );
  });
  it("refunds the amount paid in full, even when it differs", () => {
    expect(
      classifyDepositPayment(booking("declined"), { amountCents: 1500 }),
    ).toEqual({ kind: "refund", amountCents: 1500 });
  });
});

describe("F-16 AC-013 payPageState", () => {
  const before = new Date("2026-06-10T14:59:59Z");
  it("is not_found without a booking", () => {
    expect(payPageState(undefined, before)).toBe("not_found");
  });
  it.each<[BookingStatus, string]>([
    ["awaiting_deposit", "open"],
    ["requested", "not_found"],
    ["declined", "not_found"],
    ["cancelled_by_client", "not_found"],
    ["cancelled_by_studio", "not_found"],
    ["expired", "expired"],
    ["confirmed", "paid"],
    ["gallery_open", "paid"],
    ["closed", "paid"],
  ])("%s before the deadline is %s", (status, state) => {
    expect(payPageState(booking(status, deadline), before)).toBe(state);
  });
  it("is expired at the deadline and after it", () => {
    const awaiting = booking("awaiting_deposit", deadline);
    expect(payPageState(awaiting, deadline)).toBe("expired");
    expect(payPageState(awaiting, new Date("2026-06-11T00:00:00Z"))).toBe(
      "expired",
    );
  });
  it("is expired when the deadline is missing", () => {
    expect(payPageState(booking("awaiting_deposit"), before)).toBe("expired");
  });
  it("keeps an exact instant across the daylight-saving change", () => {
    // 2026-03-08 02:00 Chicago: the deadline is an instant, 48 hours later.
    const start = new Date("2026-03-07T20:00:00Z");
    const end = new Date(start.getTime() + 48 * 3_600_000);
    const awaiting = booking("awaiting_deposit", end);
    expect(payPageState(awaiting, new Date(end.getTime() - 1))).toBe("open");
    expect(payPageState(awaiting, end)).toBe("expired");
  });
});

describe("F-16 AC-034 validateCancellation", () => {
  it("accepts no note and treats a blank note as none", () => {
    expect(validateCancellation({})).toEqual({ ok: true, value: {} });
    expect(validateCancellation({ note: "   " })).toEqual({
      ok: true,
      value: { note: undefined },
    });
  });
  it("trims a note and accepts exactly 500 characters", () => {
    expect(validateCancellation({ note: " sick " })).toEqual({
      ok: true,
      value: { note: "sick" },
    });
    expect(validateCancellation({ note: "a".repeat(500) }).ok).toBe(true);
  });
  it("refuses 501 characters and a non-text note", () => {
    expect(validateCancellation({ note: "a".repeat(501) })).toEqual({
      ok: false,
      error: { code: "too_long", path: ["note"] },
    });
    expect(validateCancellation({ note: 5 }).ok).toBe(false);
  });
});
