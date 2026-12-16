import { z } from "zod";
import type { DocumentTime } from "./content-documents.js";
import {
  documentTime,
  documentType,
  missingOr,
  text,
} from "./document-schema.js";
import { ZIP_FAILURE_REASONS, ZIP_STATES } from "./delivery-rules.js";
import type { ZipFailureReason, ZipState } from "./delivery-rules.js";
import type { OrderTotals } from "./entities.js";
import type { Result } from "./result.js";
import { parseWith } from "./validate.js";

// The order document of F-19 (architecture §3, decision 46): one per booking
// in the `bookings` container with `type: "order"`. It holds the selection,
// the totals frozen when the client pressed Pay, and the current Checkout
// Session id. Never a card number, a client address or a secret.

export const ORDER_STATUSES = [
  "selecting",
  "awaiting_payment",
  "paid",
] as const;

export type OrderDocumentStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_HISTORY_KINDS = [
  "frozen",
  "session_started",
  "selection_changed",
  "session_voided",
  "paid",
  "payment_rejected",
  "share_skipped",
  "zip_queued",
  "zip_ready",
  "zip_failed",
  "delivery_email_sent",
  "delivery_email_failed",
] as const;

export type OrderHistoryKind = (typeof ORDER_HISTORY_KINDS)[number];

/** What an order was frozen with when Pay was pressed. */
export interface FrozenOrder {
  /** The photos paid for. */
  readonly photoIds: readonly string[];
  readonly includedCount: number;
  readonly extraCount: number;
  readonly totals: OrderTotals;
}

/** A Checkout Session that was voided by a selection change. */
export interface VoidedSession {
  readonly sessionId: string;
  readonly frozen: FrozenOrder;
}

/** What happened and when; carries no secret and no amount of a stranger. */
export interface OrderHistoryEntry {
  readonly kind: OrderHistoryKind;
  readonly at: DocumentTime;
  /** A short code such as `amount_mismatch`; never free text. */
  readonly reason?: string | undefined;
}

/** The delivery email after payment (F-20): sent, or failed with a code. */
export const DELIVERY_EMAIL_STATES = ["sent", "failed"] as const;

/** The shape of a short reason code such as `send_failed`. */
export const REASON_CODE = /^[a-z][a-z0-9_]*$/;

export type DeliveryEmailState = (typeof DELIVERY_EMAIL_STATES)[number];

/** The delivery part of a paid order (F-20); absent on an order made before it. */
export interface OrderDelivery {
  readonly zipState: ZipState;
  readonly zipReason?: ZipFailureReason | undefined;
  readonly zipReadyAt?: DocumentTime | undefined;
  /** The finished zip's size in bytes; absent on a zip made before it was recorded. */
  readonly zipSizeBytes?: number | undefined;
  readonly emailState?: DeliveryEmailState | undefined;
  /** A short code such as `send_failed`; never free text. */
  readonly emailReason?: string | undefined;
  readonly emailSentAt?: DocumentTime | undefined;
}

export interface OrderDocument {
  readonly id: string;
  readonly type: "order";
  readonly bookingId: string;
  readonly galleryId: string;
  /** The current selection, in the order the client chose. */
  readonly chosenPhotoIds: readonly string[];
  readonly status: OrderDocumentStatus;
  readonly frozen?: FrozenOrder | undefined;
  readonly checkoutSessionId?: string | undefined;
  readonly checkoutExpiresAt?: DocumentTime | undefined;
  readonly voided?: VoidedSession | undefined;
  readonly paidAt?: DocumentTime | undefined;
  readonly balancePaymentId?: string | undefined;
  readonly delivery?: OrderDelivery | undefined;
  readonly history: readonly OrderHistoryEntry[];
  readonly updatedAt: DocumentTime;
  readonly version: number;
}

const count = z
  .number({ error: missingOr("invalid_count") })
  .refine((value) => Number.isSafeInteger(value) && value >= 0, {
    error: "invalid_count",
  });

const cents = z
  .number({ error: missingOr("invalid_amount") })
  .refine((value) => Number.isSafeInteger(value) && value >= 0, {
    error: "invalid_amount",
  });

const photoIds = z
  .array(text, { error: missingOr("required") })
  .refine((ids) => new Set(ids).size === ids.length, {
    error: "photo_id_duplicate",
  });

const frozenSchema = z.object(
  {
    photoIds,
    includedCount: count,
    extraCount: count,
    totals: z.object(
      {
        serviceCents: cents,
        referralDiscountCents: cents,
        depositCreditedCents: cents,
        extrasCents: cents,
        balanceCents: cents,
      },
      "required",
    ),
  },
  "required",
);

const voidedSchema = z.object(
  { sessionId: text, frozen: frozenSchema },
  "required",
);

const deliverySchema = z.object(
  {
    zipState: z.enum(ZIP_STATES, "invalid_input"),
    zipReason: z.enum(ZIP_FAILURE_REASONS, "invalid_input").optional(),
    zipReadyAt: documentTime.optional(),
    zipSizeBytes: z
      .number("invalid_input")
      .int("invalid_input")
      .min(0, "invalid_input")
      .optional(),
    emailState: z.enum(DELIVERY_EMAIL_STATES, "invalid_input").optional(),
    emailReason: z
      .string("invalid_input")
      .regex(REASON_CODE, "invalid_input")
      .optional(),
    emailSentAt: documentTime.optional(),
  },
  "required",
);

const historySchema = z.object(
  {
    kind: z.enum(ORDER_HISTORY_KINDS, "invalid_input"),
    at: documentTime,
    reason: z
      .string("invalid_input")
      .regex(REASON_CODE, "invalid_input")
      .optional(),
  },
  "required",
);

export const orderDocumentSchema = z
  .object(
    {
      id: text,
      type: documentType("order"),
      bookingId: text,
      galleryId: text,
      chosenPhotoIds: photoIds,
      status: z.enum(ORDER_STATUSES, "invalid_status"),
      frozen: frozenSchema.optional(),
      checkoutSessionId: text.optional(),
      checkoutExpiresAt: documentTime.optional(),
      voided: voidedSchema.optional(),
      paidAt: documentTime.optional(),
      balancePaymentId: text.optional(),
      delivery: deliverySchema.optional(),
      history: z.array(historySchema, "required"),
      updatedAt: documentTime,
      version: count,
    },
    "required",
  )
  .superRefine((order, context) => {
    const needsFrozen = order.status !== "selecting";
    if (needsFrozen && order.frozen === undefined) {
      context.addIssue({
        code: "custom",
        path: ["frozen"],
        message: "required",
      });
    }
    if (order.status === "paid" && order.paidAt === undefined) {
      context.addIssue({
        code: "custom",
        path: ["paidAt"],
        message: "required",
      });
    }
  });

/** Checks the shape of a stored order document. */
export function validateOrderDocument(input: unknown): Result<OrderDocument> {
  return parseWith(orderDocumentSchema, input) as Result<OrderDocument>;
}

/** The zip state of an order; an order without the delivery part reads as `none`. */
export function orderZipState(order: OrderDocument): ZipState {
  return order.delivery?.zipState ?? "none";
}

/** The id of a booking's order document. */
export function orderDocumentId(bookingId: string): string {
  return `order-${bookingId}`;
}
