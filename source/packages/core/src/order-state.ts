import type { BookingTerms } from "./entities.js";
import type { DocumentTime } from "./content-documents.js";
import type { ZipFailureReason } from "./delivery-rules.js";
import {
  orderDocumentId,
  orderZipState,
  REASON_CODE,
  type FrozenOrder,
  type OrderDelivery,
  type OrderDocument,
  type OrderHistoryEntry,
  type OrderHistoryKind,
} from "./order-documents.js";
import { computeOrderTotals } from "./order-total.js";
import {
  canPay,
  selectionCounts,
  selectionRequirement,
} from "./photo-selection.js";
import { err, ok, type Result } from "./result.js";

// The order's transitions (F-19, architecture decision 46). Pure: the caller
// passes the time, ids and amounts; none of these touches a clock or Stripe.

function note(
  order: OrderDocument,
  kind: OrderHistoryKind,
  at: DocumentTime,
  reason?: string,
): readonly OrderHistoryEntry[] {
  const entry: OrderHistoryEntry =
    reason === undefined ? { kind, at } : { kind, at, reason };
  return [...order.history, entry];
}

/** A new, empty order for a booking whose gallery is open. */
export function newOrder(input: {
  readonly bookingId: string;
  readonly galleryId: string;
  readonly now: DocumentTime;
}): OrderDocument {
  return {
    id: orderDocumentId(input.bookingId),
    type: "order",
    bookingId: input.bookingId,
    galleryId: input.galleryId,
    chosenPhotoIds: [],
    status: "selecting",
    history: [],
    updatedAt: input.now,
    version: 0,
  };
}

export interface SelectionChange {
  readonly order: OrderDocument;
  /** The Checkout Session the change voided; the caller expires it. */
  readonly voidedSessionId?: string;
}

/**
 * Replaces the selection. Refused once the order is paid. A change to an
 * order awaiting payment voids its open session and the unpaid totals; the
 * voided session is kept only so a payment that already went through is still
 * recognised (AC-026). The same selection again changes nothing.
 */
export function changeSelection(
  order: OrderDocument,
  input: { readonly photoIds: readonly string[]; readonly now: DocumentTime },
): Result<SelectionChange> {
  if (order.status === "paid") return err("invalid_status", ["status"]);
  if (new Set(input.photoIds).size !== input.photoIds.length) {
    return err("photo_id_duplicate", ["photoIds"]);
  }
  const current = new Set(order.chosenPhotoIds);
  const same =
    current.size === input.photoIds.length &&
    input.photoIds.every((id) => current.has(id));
  if (same) return ok({ order });
  const changed: OrderDocument = {
    ...order,
    chosenPhotoIds: [...input.photoIds],
    history: note(order, "selection_changed", input.now),
    updatedAt: input.now,
  };
  const sessionId = order.checkoutSessionId;
  if (order.status !== "awaiting_payment" || order.frozen === undefined) {
    return ok({ order: changed });
  }
  const voided =
    sessionId === undefined ? undefined : { sessionId, frozen: order.frozen };
  return ok({
    order: {
      ...changed,
      status: "selecting",
      frozen: undefined,
      checkoutSessionId: undefined,
      checkoutExpiresAt: undefined,
      voided,
      history: [...changed.history, { kind: "session_voided", at: input.now }],
    },
    ...(sessionId === undefined ? {} : { voidedSessionId: sessionId }),
  });
}

export interface FreezeInput {
  readonly terms: Pick<
    BookingTerms,
    "priceCents" | "photoCount" | "extraPhotoCents" | "referralDiscountPercent"
  >;
  readonly referred: boolean;
  readonly depositPaidCents: number;
  /** The ready photos of the gallery; a small gallery needs fewer. */
  readonly readyPhotoCount: number;
  readonly now: DocumentTime;
}

/**
 * Pay: checks the selection rule, then freezes the selection and the totals
 * (from the booking's terms, never the live catalog) and moves the order to
 * `awaiting_payment`. Freezing again an order already awaiting payment, or a
 * paid one, is refused; the caller reuses the open session instead.
 */
export function freezeOrder(
  order: OrderDocument,
  input: FreezeInput,
): Result<OrderDocument> {
  if (order.status !== "selecting") return err("invalid_status", ["status"]);
  const needed = selectionRequirement(
    input.terms.photoCount,
    input.readyPhotoCount,
  );
  if (!needed.ok) return needed;
  const selected = order.chosenPhotoIds.length;
  const check = canPay(selected, needed.value);
  if (!check.ok) return check;
  if (!check.value.allowed) return err("invalid_order", ["chosenPhotoIds"]);
  const counts = selectionCounts(input.terms, selected);
  if (!counts.ok) return counts;
  const totals = computeOrderTotals({
    terms: input.terms,
    referred: input.referred,
    selectedPhotoCount: selected,
    depositPaidCents: input.depositPaidCents,
  });
  if (!totals.ok) return totals;
  const frozen: FrozenOrder = {
    photoIds: [...order.chosenPhotoIds],
    includedCount: counts.value.included,
    extraCount: counts.value.extras,
    totals: totals.value,
  };
  return ok({
    ...order,
    status: "awaiting_payment",
    frozen,
    history: note(order, "frozen", input.now),
    updatedAt: input.now,
  });
}

/** Records the Checkout Session started for the frozen order. */
export function attachCheckoutSession(
  order: OrderDocument,
  input: {
    readonly sessionId: string;
    readonly expiresAt: DocumentTime;
    readonly now: DocumentTime;
  },
): Result<OrderDocument> {
  if (order.status !== "awaiting_payment") {
    return err("invalid_status", ["status"]);
  }
  return ok({
    ...order,
    checkoutSessionId: input.sessionId,
    checkoutExpiresAt: input.expiresAt,
    history: note(order, "session_started", input.now),
    updatedAt: input.now,
  });
}

export interface OrderPaymentInput {
  readonly sessionId: string;
  readonly amountCents: number;
  readonly currency: string;
  readonly paymentId: string;
  readonly paidAt: DocumentTime;
}

export interface OrderPayment {
  readonly order: OrderDocument;
  /** False when the same payment was already applied (a retried event). */
  readonly changed: boolean;
}

/**
 * Applies a verified payment. The session must be the current one, or the one
 * a selection change voided while its payment was in flight (then the order is
 * paid for what it was frozen with, AC-026). The amount must equal the frozen
 * balance and the currency be `usd`; a mismatch changes nothing and the
 * caller records `rejectPayment`.
 */
export function applyOrderPayment(
  order: OrderDocument,
  input: OrderPaymentInput,
): Result<OrderPayment> {
  if (order.status === "paid") {
    return order.balancePaymentId === input.paymentId
      ? ok({ order, changed: false })
      : err("invalid_status", ["status"]);
  }
  let frozen: FrozenOrder | undefined;
  if (
    order.status === "awaiting_payment" &&
    order.checkoutSessionId === input.sessionId
  ) {
    frozen = order.frozen;
  } else if (order.voided?.sessionId === input.sessionId) {
    frozen = order.voided.frozen;
  }
  if (frozen === undefined) return err("invalid_order", ["sessionId"]);
  if (
    input.currency.toLowerCase() !== "usd" ||
    input.amountCents !== frozen.totals.balanceCents
  ) {
    return err("invalid_amount", ["amountCents"]);
  }
  return ok({
    order: {
      ...order,
      status: "paid",
      chosenPhotoIds: [...frozen.photoIds],
      frozen,
      voided: undefined,
      paidAt: input.paidAt,
      balancePaymentId: input.paymentId,
      history: note(order, "paid", input.paidAt),
      updatedAt: input.paidAt,
    },
    changed: true,
  });
}

/**
 * Confirms an order whose frozen balance is $0, with no Stripe session (D4).
 * Idempotent: a paid order is returned unchanged.
 */
export function confirmZeroBalance(
  order: OrderDocument,
  input: { readonly paymentId: string; readonly paidAt: DocumentTime },
): Result<OrderPayment> {
  if (order.status === "paid") return ok({ order, changed: false });
  if (order.status !== "awaiting_payment" || order.frozen === undefined) {
    return err("invalid_status", ["status"]);
  }
  if (order.frozen.totals.balanceCents !== 0) {
    return err("invalid_amount", ["balanceCents"]);
  }
  return ok({
    order: {
      ...order,
      status: "paid",
      paidAt: input.paidAt,
      balancePaymentId: input.paymentId,
      history: note(order, "paid", input.paidAt),
      updatedAt: input.paidAt,
    },
    changed: true,
  });
}

/** Records a payment that was refused (a mismatch or a stale session). */
export function rejectPayment(
  order: OrderDocument,
  input: { readonly reason: string; readonly at: DocumentTime },
): OrderDocument {
  return {
    ...order,
    history: note(order, "payment_rejected", input.at, input.reason),
    updatedAt: input.at,
  };
}

export interface OrderDeliveryChange {
  readonly order: OrderDocument;
  /** False when the order was already in the asked state (a retry). */
  readonly changed: boolean;
}

function withDelivery(
  order: OrderDocument,
  delivery: OrderDelivery,
  kind: OrderHistoryKind,
  at: DocumentTime,
  reason?: string,
): OrderDeliveryChange {
  return {
    order: {
      ...order,
      delivery,
      history: note(order, kind, at, reason),
      updatedAt: at,
    },
    changed: true,
  };
}

/** The delivery part of a paid order; `none` while it has none. */
function deliveryOf(order: OrderDocument): OrderDelivery {
  return order.delivery ?? { zipState: "none" };
}

/**
 * Queues the zip of a paid order: `none` or `failed` (the rebuild) becomes
 * `preparing`. An order already `preparing` or `ready` is returned unchanged.
 */
export function queueZip(
  order: OrderDocument,
  input: { readonly at: DocumentTime },
): Result<OrderDeliveryChange> {
  if (order.status !== "paid") return err("invalid_status", ["status"]);
  const state = orderZipState(order);
  if (state === "preparing" || state === "ready") {
    return ok({ order, changed: false });
  }
  return ok(
    withDelivery(
      order,
      { zipState: "preparing", ...emailPart(order) },
      "zip_queued",
      input.at,
    ),
  );
}

function emailPart(order: OrderDocument): Partial<OrderDelivery> {
  const { emailState, emailReason, emailSentAt } = deliveryOf(order);
  return {
    ...(emailState === undefined ? {} : { emailState }),
    ...(emailReason === undefined ? {} : { emailReason }),
    ...(emailSentAt === undefined ? {} : { emailSentAt }),
  };
}

/** The job finished the zip: `preparing` becomes `ready`; `ready` again changes nothing. */
export function markZipReady(
  order: OrderDocument,
  input: { readonly sizeBytes?: number; readonly at: DocumentTime },
): Result<OrderDeliveryChange> {
  const state = orderZipState(order);
  if (state === "ready") return ok({ order, changed: false });
  if (
    input.sizeBytes !== undefined &&
    (!Number.isSafeInteger(input.sizeBytes) || input.sizeBytes < 0)
  )
    return err("invalid_input", ["delivery", "zipSizeBytes"]);
  if (state !== "preparing") return err("invalid_status", ["delivery"]);
  return ok(
    withDelivery(
      order,
      {
        zipState: "ready",
        zipReadyAt: input.at,
        ...(input.sizeBytes === undefined
          ? {}
          : { zipSizeBytes: input.sizeBytes }),
        ...emailPart(order),
      },
      "zip_ready",
      input.at,
    ),
  );
}

/** The job gave up: `preparing` becomes `failed` with a code; `failed` again changes nothing. */
export function markZipFailed(
  order: OrderDocument,
  input: { readonly reason: ZipFailureReason; readonly at: DocumentTime },
): Result<OrderDeliveryChange> {
  const state = orderZipState(order);
  if (state === "failed") return ok({ order, changed: false });
  if (state !== "preparing") return err("invalid_status", ["delivery"]);
  return ok(
    withDelivery(
      order,
      { zipState: "failed", zipReason: input.reason, ...emailPart(order) },
      "zip_failed",
      input.at,
      input.reason,
    ),
  );
}

/** The delivery email went out; sent again changes nothing. */
export function markEmailSent(
  order: OrderDocument,
  input: { readonly at: DocumentTime },
): Result<OrderDeliveryChange> {
  if (order.status !== "paid") return err("invalid_status", ["status"]);
  const current = deliveryOf(order);
  if (current.emailState === "sent") return ok({ order, changed: false });
  return ok(
    withDelivery(
      order,
      {
        zipState: current.zipState,
        ...(current.zipReason === undefined
          ? {}
          : { zipReason: current.zipReason }),
        ...(current.zipReadyAt === undefined
          ? {}
          : { zipReadyAt: current.zipReadyAt }),
        ...(current.zipSizeBytes === undefined
          ? {}
          : { zipSizeBytes: current.zipSizeBytes }),
        emailState: "sent",
        emailSentAt: input.at,
      },
      "delivery_email_sent",
      input.at,
    ),
  );
}

/** The admin sent the delivery email again: records the new time, even when it was sent before. */
export function markEmailResent(
  order: OrderDocument,
  input: { readonly at: DocumentTime },
): Result<OrderDeliveryChange> {
  if (order.status !== "paid") return err("invalid_status", ["status"]);
  const current = deliveryOf(order);
  return ok(
    withDelivery(
      order,
      {
        zipState: current.zipState,
        ...(current.zipReason === undefined
          ? {}
          : { zipReason: current.zipReason }),
        ...(current.zipReadyAt === undefined
          ? {}
          : { zipReadyAt: current.zipReadyAt }),
        ...(current.zipSizeBytes === undefined
          ? {}
          : { zipSizeBytes: current.zipSizeBytes }),
        emailState: "sent",
        emailSentAt: input.at,
      },
      "delivery_email_sent",
      input.at,
    ),
  );
}

/** The delivery email could not be sent; an email already sent is never marked failed. */
export function markEmailFailed(
  order: OrderDocument,
  input: { readonly reason: string; readonly at: DocumentTime },
): Result<OrderDeliveryChange> {
  if (order.status !== "paid") return err("invalid_status", ["status"]);
  if (!REASON_CODE.test(input.reason)) {
    return err("invalid_input", ["reason"]);
  }
  const current = deliveryOf(order);
  if (current.emailState === "sent") return ok({ order, changed: false });
  return ok(
    withDelivery(
      order,
      { ...current, emailState: "failed", emailReason: input.reason },
      "delivery_email_failed",
      input.at,
      input.reason,
    ),
  );
}
