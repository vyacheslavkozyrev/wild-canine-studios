import { describe, expect, it } from "vitest";
import {
  applyOrderPayment,
  attachCheckoutSession,
  changeSelection,
  confirmZeroBalance,
  freezeOrder,
  markEmailFailed,
  markEmailResent,
  markEmailSent,
  markZipFailed,
  markZipReady,
  queueZip,
  orderZipState,
  newOrder,
  rejectPayment,
  type OrderDocument,
} from "../src/index";

const t0 = "2026-12-15T10:00:00.000Z";
const t1 = "2026-12-15T11:00:00.000Z";
const terms = {
  priceCents: 10000,
  photoCount: 2,
  extraPhotoCents: 1500,
  referralDiscountPercent: 10,
};
const freezeInput = {
  terms,
  referred: false,
  depositPaidCents: 2000,
  readyPhotoCount: 5,
  now: t0,
};

function ok<T>(r: { ok: boolean; value?: T }): T {
  if (!r.ok) throw new Error("expected ok");
  return r.value as T;
}

function selecting(ids: string[]): OrderDocument {
  const base = newOrder({ bookingId: "b-1", galleryId: "g-1", now: t0 });
  return ok(changeSelection(base, { photoIds: ids, now: t0 })).order;
}

function awaiting(ids = ["p1", "p2", "p3"]): OrderDocument {
  const frozen = ok(freezeOrder(selecting(ids), freezeInput));
  return ok(
    attachCheckoutSession(frozen, {
      sessionId: "cs_1",
      expiresAt: t1,
      now: t0,
    }),
  );
}

describe("F-19 order state", () => {
  it("F-19 AC-043 starts empty and selecting", () => {
    const o = newOrder({ bookingId: "b-1", galleryId: "g-1", now: t0 });
    expect(o).toMatchObject({
      id: "order-b-1",
      status: "selecting",
      chosenPhotoIds: [],
    });
  });

  it("F-19 AC-005 changeSelection is idempotent for the same set", () => {
    const o = selecting(["p1", "p2"]);
    const again = ok(changeSelection(o, { photoIds: ["p2", "p1"], now: t1 }));
    expect(again.order).toBe(o);
  });

  it("F-19 AC-005 refuses duplicate photo ids", () => {
    const r = changeSelection(selecting([]), { photoIds: ["a", "a"], now: t0 });
    expect(!r.ok && r.error.code).toBe("photo_id_duplicate");
  });

  it("F-19 AC-015 Pay freezes the selection and totals from the terms", () => {
    const frozen = ok(freezeOrder(selecting(["p1", "p2", "p3"]), freezeInput));
    expect(frozen.status).toBe("awaiting_payment");
    expect(frozen.frozen).toMatchObject({
      includedCount: 2,
      extraCount: 1,
      totals: { extrasCents: 1500, balanceCents: 9500 },
      photoIds: ["p1", "p2", "p3"],
    });
  });

  it("F-19 AC-015 refuses Pay with too few photos, or an order not selecting", () => {
    const few = freezeOrder(selecting(["p1"]), freezeInput);
    expect(!few.ok && few.error.code).toBe("invalid_order");
    const again = freezeOrder(awaiting(), freezeInput);
    expect(!again.ok && again.error.code).toBe("invalid_status");
  });

  it("F-19 AC-015 a small gallery needs only its ready photos", () => {
    const r = freezeOrder(selecting(["p1"]), {
      ...freezeInput,
      readyPhotoCount: 1,
    });
    expect(r.ok).toBe(true);
  });

  it("F-19 AC-022 AC-023 a change voids the open session and the totals", () => {
    const change = ok(
      changeSelection(awaiting(), { photoIds: ["p1", "p2"], now: t1 }),
    );
    expect(change.voidedSessionId).toBe("cs_1");
    expect(change.order).toMatchObject({
      status: "selecting",
      frozen: undefined,
      checkoutSessionId: undefined,
      voided: { sessionId: "cs_1" },
    });
    expect(change.order.history.at(-1)?.kind).toBe("session_voided");
    const refrozen = ok(freezeOrder(change.order, freezeInput));
    expect(refrozen.frozen?.totals.balanceCents).toBe(8000);
  });

  it("F-19 AC-025 refuses a change after payment", () => {
    const paid = ok(
      applyOrderPayment(awaiting(), {
        sessionId: "cs_1",
        amountCents: 9500,
        currency: "usd",
        paymentId: "pay-1",
        paidAt: t1,
      }),
    ).order;
    const r = changeSelection(paid, { photoIds: ["p9"], now: t1 });
    expect(!r.ok && r.error.code).toBe("invalid_status");
  });

  it("F-19 AC-028 marks the order paid and is idempotent", () => {
    const input = {
      sessionId: "cs_1",
      amountCents: 9500,
      currency: "USD",
      paymentId: "pay-1",
      paidAt: t1,
    };
    const first = ok(applyOrderPayment(awaiting(), input));
    expect(first.changed).toBe(true);
    expect(first.order).toMatchObject({
      status: "paid",
      paidAt: t1,
      balancePaymentId: "pay-1",
    });
    const second = ok(applyOrderPayment(first.order, input));
    expect(second.changed).toBe(false);
    const other = applyOrderPayment(first.order, {
      ...input,
      paymentId: "pay-2",
    });
    expect(other.ok).toBe(false);
  });

  it.each([
    ["wrong amount", { amountCents: 9400 }],
    ["wrong currency", { currency: "eur" }],
  ])("F-19 AC-030 refuses %s", (_n, change) => {
    const r = applyOrderPayment(awaiting(), {
      sessionId: "cs_1",
      amountCents: 9500,
      currency: "usd",
      paymentId: "pay-1",
      paidAt: t1,
      ...change,
    });
    expect(!r.ok && r.error.code).toBe("invalid_amount");
  });

  it("F-19 AC-030 refuses a session that is not the current one", () => {
    const r = applyOrderPayment(awaiting(), {
      sessionId: "cs_other",
      amountCents: 9500,
      currency: "usd",
      paymentId: "pay-1",
      paidAt: t1,
    });
    expect(!r.ok && r.error.code).toBe("invalid_order");
  });

  it("F-19 AC-026 a payment racing a change is paid for the frozen selection", () => {
    const changed = ok(
      changeSelection(awaiting(), { photoIds: ["p1", "p2"], now: t1 }),
    ).order;
    const paid = ok(
      applyOrderPayment(changed, {
        sessionId: "cs_1",
        amountCents: 9500,
        currency: "usd",
        paymentId: "pay-1",
        paidAt: t1,
      }),
    ).order;
    expect(paid.status).toBe("paid");
    expect(paid.chosenPhotoIds).toEqual(["p1", "p2", "p3"]);
    expect(paid.frozen?.totals.balanceCents).toBe(9500);
  });

  it("F-19 AC-026 a voided session is still paid after the client pressed Pay again", () => {
    const changed = ok(
      changeSelection(awaiting(), { photoIds: ["p1", "p2"], now: t1 }),
    ).order;
    const again = ok(freezeOrder(changed, freezeInput));
    const paid = ok(
      applyOrderPayment(again, {
        sessionId: "cs_1",
        amountCents: 9500,
        currency: "usd",
        paymentId: "pay-1",
        paidAt: t1,
      }),
    ).order;
    expect(paid.status).toBe("paid");
    expect(paid.chosenPhotoIds).toEqual(["p1", "p2", "p3"]);
  });

  it("F-19 AC-028 confirms a zero balance without a session", () => {
    const zero = ok(
      freezeOrder(selecting(["p1", "p2"]), {
        ...freezeInput,
        depositPaidCents: 10000,
      }),
    );
    const done = ok(confirmZeroBalance(zero, { paymentId: "p0", paidAt: t1 }));
    expect(done.order.status).toBe("paid");
    expect(
      ok(confirmZeroBalance(done.order, { paymentId: "p0", paidAt: t1 }))
        .changed,
    ).toBe(false);
    const notZero = confirmZeroBalance(awaiting(), {
      paymentId: "p0",
      paidAt: t1,
    });
    expect(!notZero.ok && notZero.error.code).toBe("invalid_amount");
  });

  it("F-19 AC-030 records a rejected payment in the history", () => {
    const o = rejectPayment(awaiting(), { reason: "amount_mismatch", at: t1 });
    expect(o.history.at(-1)).toEqual({
      kind: "payment_rejected",
      at: t1,
      reason: "amount_mismatch",
    });
    expect(o.status).toBe("awaiting_payment");
  });
});

function paid(): OrderDocument {
  const order = awaiting();
  return ok(
    applyOrderPayment(order, {
      sessionId: "cs_1",
      amountCents: order.frozen?.totals.balanceCents ?? 0,
      currency: "usd",
      paymentId: "pi_1",
      paidAt: t1,
    }),
  ).order;
}

describe("F-20 order delivery", () => {
  it("F-20 AC-017 queues the zip once and never rebuilds a ready one", () => {
    const queued = ok(queueZip(paid(), { at: t1 }));
    expect(queued.changed).toBe(true);
    expect(orderZipState(queued.order)).toBe("preparing");
    expect(queued.order.history.at(-1)?.kind).toBe("zip_queued");
    expect(ok(queueZip(queued.order, { at: t1 })).changed).toBe(false);
    const ready = ok(markZipReady(queued.order, { at: t1 }));
    expect(ready.order.delivery?.zipReadyAt).toBe(t1);
    expect(ready.order.delivery?.zipSizeBytes).toBeUndefined();
    expect(ok(markZipReady(ready.order, { at: t1 })).changed).toBe(false);
    expect(ok(queueZip(ready.order, { at: t1 })).changed).toBe(false);
  });

  it("F-20 AC-017 refuses to queue a zip for an unpaid order", () => {
    expect(queueZip(awaiting(), { at: t1 }).ok).toBe(false);
  });

  it("F-20 AC-018 a failed zip keeps its code and is rebuilt by queueing again", () => {
    const queued = ok(queueZip(paid(), { at: t1 })).order;
    const failed = ok(
      markZipFailed(queued, { reason: "storage_error", at: t1 }),
    );
    expect(failed.order.delivery?.zipReason).toBe("storage_error");
    expect(failed.order.history.at(-1)).toEqual({
      kind: "zip_failed",
      at: t1,
      reason: "storage_error",
    });
    expect(
      ok(markZipFailed(failed.order, { reason: "unexpected", at: t1 })).changed,
    ).toBe(false);
    const rebuilt = ok(queueZip(failed.order, { at: t1 })).order;
    expect(orderZipState(rebuilt)).toBe("preparing");
    expect(rebuilt.delivery?.zipReason).toBeUndefined();
  });

  it("F-20 AC-014 records the zip size and rejects a bad one", () => {
    const queued = ok(queueZip(paid(), { at: t1 })).order;
    const ready = ok(markZipReady(queued, { sizeBytes: 412, at: t1 })).order;
    expect(ready.delivery?.zipSizeBytes).toBe(412);
    expect(
      ok(markZipReady(queued, { sizeBytes: 0, at: t1 })).order.delivery
        ?.zipSizeBytes,
    ).toBe(0);
    for (const bad of [-1, 1.5, Number.NaN]) {
      expect(markZipReady(queued, { sizeBytes: bad, at: t1 }).ok).toBe(false);
    }
  });

  it("F-20 AC-017 refuses ready or failed from none, and failed from ready", () => {
    expect(markZipReady(paid(), { at: t1 }).ok).toBe(false);
    expect(markZipFailed(paid(), { reason: "unexpected", at: t1 }).ok).toBe(
      false,
    );
    const queued = ok(queueZip(paid(), { at: t1 })).order;
    const ready = ok(markZipReady(queued, { at: t1 })).order;
    expect(markZipFailed(ready, { reason: "unexpected", at: t1 }).ok).toBe(
      false,
    );
  });

  it("F-20 AC-027 records the email sent once and keeps the zip state", () => {
    const queued = ok(queueZip(paid(), { at: t1 })).order;
    const sent = ok(markEmailSent(queued, { at: t1 }));
    expect(sent.changed).toBe(true);
    expect(sent.order.delivery?.zipState).toBe("preparing");
    expect(sent.order.delivery?.emailState).toBe("sent");
    expect(ok(markEmailSent(sent.order, { at: t1 })).changed).toBe(false);
    expect(
      ok(markEmailFailed(sent.order, { reason: "send_failed", at: t1 }))
        .changed,
    ).toBe(false);
  });

  it("F-20 AC-029 a resend records the new time on a sent email and refuses an unpaid order", () => {
    const sent = ok(markEmailSent(paid(), { at: t1 })).order;
    const again = ok(markEmailResent(sent, { at: "2026-12-21T10:00:00.000Z" }));
    expect(again.changed).toBe(true);
    expect(again.order.delivery?.emailSentAt).toBe("2026-12-21T10:00:00.000Z");
    expect(again.order.history.at(-1)?.kind).toBe("delivery_email_sent");
    expect(markEmailResent(awaiting(), { at: t1 }).ok).toBe(false);
  });

  it("F-20 AC-028 records a failed email with a code, and a later send clears it", () => {
    const failed = ok(
      markEmailFailed(paid(), { reason: "send_failed", at: t1 }),
    );
    expect(failed.order.delivery?.emailReason).toBe("send_failed");
    expect(failed.order.history.at(-1)?.kind).toBe("delivery_email_failed");
    const sent = ok(markEmailSent(failed.order, { at: t1 })).order;
    expect(sent.delivery?.emailState).toBe("sent");
    expect(sent.delivery?.emailReason).toBeUndefined();
  });

  it("F-20 AC-028 refuses a free-text reason and an unpaid order", () => {
    expect(markEmailFailed(paid(), { reason: "Bad: x", at: t1 }).ok).toBe(
      false,
    );
    expect(markEmailSent(awaiting(), { at: t1 }).ok).toBe(false);
  });

  it("F-20 AC-013 an old order without the part reads as none", () => {
    expect(orderZipState(paid())).toBe("none");
  });
});
