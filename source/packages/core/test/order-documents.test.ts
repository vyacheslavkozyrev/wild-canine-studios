import { describe, expect, it } from "vitest";
import {
  orderDocumentId,
  orderZipState,
  validateOrderDocument,
  type OrderDocument,
} from "../src/index";

const time = "2026-12-15T15:00:00.000Z";
const order = {
  id: "order-b-1",
  type: "order",
  bookingId: "b-1",
  galleryId: "gallery-b-1",
  chosenPhotoIds: ["p1", "p2"],
  status: "selecting",
  history: [{ kind: "selection_changed", at: time }],
  updatedAt: time,
  version: 1,
};
const frozen = {
  photoIds: ["p1", "p2"],
  includedCount: 2,
  extraCount: 0,
  totals: {
    serviceCents: 10000,
    referralDiscountCents: 0,
    depositCreditedCents: 2000,
    extrasCents: 0,
    balanceCents: 8000,
  },
};

function check(change: Record<string, unknown>) {
  return validateOrderDocument({ ...order, ...change });
}

describe("F-19 order document", () => {
  it("F-19 AC-043 names the document after the booking", () => {
    expect(orderDocumentId("b-1")).toBe("order-b-1");
  });

  it("F-19 AC-015 accepts a selecting order and a frozen one", () => {
    expect(validateOrderDocument(order).ok).toBe(true);
    const r = check({
      status: "awaiting_payment",
      frozen,
      checkoutSessionId: "cs_1",
      checkoutExpiresAt: time,
    });
    expect(r.ok).toBe(true);
    const typed: OrderDocument | undefined = r.ok ? r.value : undefined;
    expect(typed?.frozen?.totals.balanceCents).toBe(8000);
  });

  it.each([
    ["wrong type", { type: "gallery" }, "invalid_document_type"],
    ["unknown status", { status: "done" }, "invalid_status"],
    ["duplicate photo", { chosenPhotoIds: ["p1", "p1"] }, "photo_id_duplicate"],
    ["awaiting without frozen", { status: "awaiting_payment" }, "required"],
    ["paid without time", { status: "paid", frozen }, "required"],
    ["bad version", { version: -1 }, "invalid_count"],
    [
      "free text reason",
      { history: [{ kind: "payment_rejected", at: time, reason: "Bad: x" }] },
      "invalid_input",
    ],
    [
      "fractional balance",
      {
        status: "awaiting_payment",
        frozen: { ...frozen, totals: { ...frozen.totals, balanceCents: 1.5 } },
      },
      "invalid_amount",
    ],
  ])("F-19 AC-015 refuses %s", (_name, change, code) => {
    const r = check(change);
    expect(!r.ok && r.error.code).toBe(code);
  });

  it("F-20 AC-017 an order without the delivery part reads as none", () => {
    const r = validateOrderDocument(order);
    expect(r.ok && orderZipState(r.value)).toBe("none");
  });

  it("F-20 AC-018 accepts a delivery part with a reason code and new history kinds", () => {
    const r = check({
      status: "paid",
      frozen,
      paidAt: time,
      delivery: {
        zipState: "failed",
        zipReason: "original_missing",
        emailState: "failed",
        emailReason: "send_failed",
      },
      history: [
        { kind: "zip_queued", at: time },
        { kind: "zip_failed", at: time, reason: "original_missing" },
        { kind: "delivery_email_failed", at: time, reason: "send_failed" },
      ],
    });
    expect(r.ok).toBe(true);
  });

  it.each([
    ["unknown zip state", { zipState: "done" }],
    ["free text zip reason", { zipState: "failed", zipReason: "Disk full" }],
    ["free text email reason", { zipState: "none", emailReason: "Bad: x" }],
  ])("F-20 AC-018 refuses %s", (_name, delivery) => {
    const r = check({ status: "paid", frozen, paidAt: time, delivery });
    expect(r.ok).toBe(false);
  });
});
