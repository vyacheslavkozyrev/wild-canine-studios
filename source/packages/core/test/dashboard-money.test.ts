import { describe, expect, it } from "vitest";
import { paymentTotals, referralOwed } from "../src/dashboard-money";
import type { PaymentKind, PaymentStatus } from "../src/entities";

let n = 0;
const pay = (
  kind: PaymentKind,
  amountCents: number,
  at: string,
  status: PaymentStatus = "succeeded",
  needsRefund?: string,
) => ({
  id: `p${++n}`,
  bookingId: `b${n}`,
  kind,
  amountCents,
  status,
  at: new Date(at),
  ...(needsRefund ? { needsRefund } : {}),
});

describe("F-23 paymentTotals", () => {
  const now = new Date("2026-06-15T17:00:00Z");

  it("F-23 AC-016 sums per kind, refunds and net for the month and 30 days", () => {
    const t = paymentTotals(
      [
        pay("deposit", 2000, "2026-06-02T15:00:00Z"),
        pay("balance", 30000, "2026-06-10T15:00:00Z"),
        pay("restoring", 1500, "2026-06-11T15:00:00Z"),
        pay("refund", 2000, "2026-06-12T15:00:00Z"),
        pay("deposit", 2000, "2026-05-25T15:00:00Z"),
        pay("deposit", 2000, "2026-04-01T15:00:00Z"),
      ],
      now,
    );
    expect(t.month).toEqual({
      deposit: 2000,
      balance: 30000,
      restoring: 1500,
      receivedCents: 33500,
      refundedCents: 2000,
      netCents: 31500,
    });
    expect(t.last30Days.deposit).toBe(4000);
    expect(t.last30Days.netCents).toBe(33500 + 2000 - 2000);
  });

  it("F-23 AC-017 counts succeeded payments only", () => {
    const t = paymentTotals(
      [
        pay("deposit", 2000, "2026-06-02T15:00:00Z", "pending"),
        pay("deposit", 2000, "2026-06-02T15:00:00Z", "failed"),
        pay("deposit", 500, "2026-06-02T15:00:00Z"),
      ],
      now,
    );
    expect(t.month.receivedCents).toBe(500);
    expect(t.last30Days.receivedCents).toBe(500);
  });

  it("F-23 AC-018 places a payment by its Chicago month", () => {
    const july = new Date("2026-07-10T17:00:00Z");
    const t = paymentTotals(
      [
        // 23:30 Chicago on 30 June (05:30Z on 1 July): June
        pay("deposit", 100, "2026-07-01T04:30:00Z"),
        // 00:00 Chicago on 1 July: July
        pay("deposit", 200, "2026-07-01T05:00:00Z"),
      ],
      july,
    );
    expect(t.month.deposit).toBe(200);
    expect(
      paymentTotals([pay("deposit", 100, "2026-07-01T04:30:00Z")], now).month
        .deposit,
    ).toBe(100);
  });

  it("F-23 AC-019 uses the recorded amount", () => {
    const t = paymentTotals(
      [pay("deposit", 1234, "2026-06-02T15:00:00Z")],
      now,
    );
    expect(t.month.deposit).toBe(1234);
  });

  it("F-23 AC-020 lists needsRefund payments and still counts them", () => {
    const flagged = pay(
      "restoring",
      1500,
      "2026-06-11T15:00:00Z",
      "succeeded",
      "gallery_open",
    );
    const t = paymentTotals([flagged], now);
    expect(t.needsRefund).toEqual([
      {
        paymentId: flagged.id,
        bookingId: flagged.bookingId,
        amountCents: 1500,
      },
    ]);
    expect(t.month.restoring).toBe(1500);
  });

  it("F-23 AC-021 shows zero with no payments", () => {
    const zero = {
      deposit: 0,
      balance: 0,
      restoring: 0,
      receivedCents: 0,
      refundedCents: 0,
      netCents: 0,
    };
    expect(paymentTotals([], now)).toEqual({
      month: zero,
      last30Days: zero,
      needsRefund: [],
    });
  });

  it("F-23 AC-038 uses the passed clock for the 30-day edge", () => {
    const t = paymentTotals(
      [
        pay("deposit", 100, "2026-05-16T17:00:00Z"),
        pay("deposit", 200, "2026-05-16T17:00:01Z"),
        pay("deposit", 400, "2026-06-16T00:00:00Z"),
      ],
      now,
    );
    expect(t.last30Days.deposit).toBe(200);
  });
});

describe("F-23 referralOwed", () => {
  const refs = [
    { id: "a", name: "Ann" },
    { id: "b", name: "Bob" },
    { id: "c", name: "Cy" },
  ];

  it("F-23 AC-022 totals owed and lists positive balances, largest first", () => {
    const r = referralOwed(
      [
        { referrerId: "a", amountCents: 1000 },
        { referrerId: "b", amountCents: 5000 },
        { referrerId: "b", amountCents: 500 },
      ],
      [{ referrerId: "a", amountCents: 400 }],
      refs,
    );
    expect(r.totalOwedCents).toBe(6100);
    expect(r.rows.map((x) => [x.referrerId, x.owedCents])).toEqual([
      ["b", 5500],
      ["a", 600],
    ]);
    expect(r.more).toBe(0);
  });

  it("F-23 AC-022 shows at most 10 rows with the rest counted", () => {
    const many = Array.from({ length: 13 }, (_, i) => ({
      id: `r${i}`,
      name: `N${i}`,
    }));
    const r = referralOwed(
      many.map((m, i) => ({ referrerId: m.id, amountCents: 100 + i })),
      [],
      many,
    );
    expect(r.shown).toHaveLength(10);
    expect(r.more).toBe(3);
    expect(r.shown[0]?.referrerId).toBe("r12");
  });

  it("F-23 AC-023 omits a settled referrer and handles a zero total", () => {
    const r = referralOwed(
      [{ referrerId: "a", amountCents: 1000 }],
      [{ referrerId: "a", amountCents: 1000 }],
      refs,
    );
    expect(r.rows).toEqual([]);
    expect(r.totalOwedCents).toBe(0);
  });
});
