import { describe, expect, it } from "vitest";
import type { Service } from "../src/index";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  buildRequestedBooking,
  validateBookingDocument,
  validatePaymentDocument,
  validateSessionRequest,
} from "../src/index";

const time = "2026-12-11T15:00:00.000Z";
const payment = {
  id: "pay-1",
  type: "payment",
  bookingId: "b-1",
  kind: "deposit",
  stripeCheckoutSessionId: "cs_test_1",
  stripePaymentIntentId: "pi_1",
  stripeEventIds: ["evt_1"],
  amountCents: 2000,
  status: "succeeded",
  at: time,
  createdAt: time,
  updatedAt: time,
};

function failure(result: { ok: boolean; error?: unknown }) {
  return result.ok ? null : result.error;
}

describe("F-16 AC-020 payment document", () => {
  it("accepts a deposit and a refund", () => {
    expect(validatePaymentDocument(payment).ok).toBe(true);
    const refund = {
      ...payment,
      kind: "refund",
      status: "pending",
      stripeRefundId: "re_1",
    };
    expect(validatePaymentDocument(refund).ok).toBe(true);
  });

  it("accepts a payment without Stripe ids yet", () => {
    const bare: Record<string, unknown> = { ...payment };
    delete bare["stripePaymentIntentId"];
    delete bare["stripeCheckoutSessionId"];
    expect(validatePaymentDocument(bare).ok).toBe(true);
  });

  it.each([
    [{ type: "booking" }, "invalid_document_type", ["type"]],
    [{ bookingId: " " }, "required", ["bookingId"]],
    [{ kind: "tip" }, "invalid_input", ["kind"]],
    [{ status: "paid" }, "invalid_input", ["status"]],
    [{ at: "yesterday" }, "invalid_time", ["at"]],
    [{ stripeEventIds: undefined }, "required", ["stripeEventIds"]],
    [
      { stripeCheckoutSessionId: 5 },
      "invalid_input",
      ["stripeCheckoutSessionId"],
    ],
  ])("rejects %j", (change, code, path) => {
    expect(failure(validatePaymentDocument({ ...payment, ...change }))).toEqual(
      { code, path },
    );
  });
});

describe("F-16 AC-037 payment amount is integer cents", () => {
  it.each([
    [20.5, "invalid_amount"],
    [0, "invalid_amount"],
    [-2000, "invalid_amount"],
    ["2000", "invalid_amount"],
    [undefined, "required"],
    [Number.NaN, "invalid_amount"],
  ])("rejects an amount of %j", (amountCents, code) => {
    expect(
      failure(validatePaymentDocument({ ...payment, amountCents })),
    ).toEqual({ code, path: ["amountCents"] });
  });
});

describe("F-16 AC-033 refund payment lifecycle states", () => {
  it.each(["pending", "succeeded", "failed"])("accepts %s", (status) => {
    const refund = { ...payment, kind: "refund", status };
    expect(validatePaymentDocument(refund).ok).toBe(true);
  });
});

const standard = LAUNCH_SERVICES[2] as Service;
const now = new Date("2026-12-03T18:00:00Z");

function booking(extra: object = {}) {
  const parsed = validateSessionRequest(
    {
      serviceId: standard.id,
      client: { name: "Ann Lee", email: "ann@x.com", phone: "+1 847 555 0100" },
      location: "Elm Park",
      pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
      preferredChoices: [{ date: "2026-12-12", band: "morning" }],
      language: "en",
      adultConfirmed: true,
      rulesAccepted: true,
      rulesTextVersion: "9",
      release: {
        choice: "pet_only",
        partnerSharing: { share: false },
        releaseTextVersion: "9",
      },
      signature: { fullName: "Ann Lee", consent: true },
      childrenFirstNames: [],
      otherAdults: [],
    },
    now,
  );
  if (!parsed.ok) throw new Error("fixture invalid");
  const built = buildRequestedBooking(
    parsed.value,
    standard,
    DEFAULT_PRICING_SETTINGS,
    undefined,
    now,
    "b1",
  );
  if (!built.ok) throw new Error("fixture invalid");
  return { ...built.value, ...extra };
}

describe("F-16 AC-020 booking document new fields", () => {
  it("still parses an old document without the new fields", () => {
    expect(validateBookingDocument(booking()).ok).toBe(true);
  });

  it("accepts the pay token hash and the notes", () => {
    const result = validateBookingDocument(
      booking({
        payTokenHash: "a".repeat(64),
        declineNote: "x".repeat(1000),
        cancellationNote: "y".repeat(500),
      }),
    );
    expect(result.ok).toBe(true);
  });

  it.each([
    [{ declineNote: "x".repeat(1001) }, "invalid_text", ["declineNote"]],
    [
      { cancellationNote: "y".repeat(501) },
      "invalid_text",
      ["cancellationNote"],
    ],
    [{ declineNote: 5 }, "invalid_text", ["declineNote"]],
    [{ payTokenHash: 5 }, "invalid_input", ["payTokenHash"]],
  ])("rejects %j", (change, code, path) => {
    expect(failure(validateBookingDocument(booking(change)))).toEqual({
      code,
      path,
    });
  });
});

describe("F-19 AC-043 balance payment kind", () => {
  it("accepts a balance payment and still rejects an unknown kind", () => {
    expect(validatePaymentDocument({ ...payment, kind: "balance" }).ok).toBe(
      true,
    );
    expect(validatePaymentDocument({ ...payment, kind: "tip" }).ok).toBe(false);
  });
});

describe("F-21 AC-024 restoring payment document", () => {
  it("accepts a payment of kind restoring", () => {
    expect(validatePaymentDocument({ ...payment, kind: "restoring" }).ok).toBe(
      true,
    );
  });
});

describe("F-21 AC-027 needsRefund", () => {
  it("F-21 AC-027 accepts a restoring payment flagged as needing a refund and refuses another reason", () => {
    const base = {
      id: "r1",
      type: "payment",
      bookingId: "b1",
      kind: "restoring",
      stripeEventIds: ["evt"],
      amountCents: 2500,
      status: "succeeded",
      at: "2026-12-14T10:00:00.000Z",
      createdAt: "2026-12-14T10:00:00.000Z",
      updatedAt: "2026-12-14T10:00:00.000Z",
    };
    expect(
      validatePaymentDocument({ ...base, needsRefund: "gallery_open" }).ok,
    ).toBe(true);
    expect(validatePaymentDocument({ ...base, needsRefund: "other" }).ok).toBe(
      false,
    );
  });
});
