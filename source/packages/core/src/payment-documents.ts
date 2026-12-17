import { z } from "zod";
import type { DocumentTime } from "./content-documents.js";
import {
  documentTime,
  documentType,
  missingOr,
  text,
} from "./document-schema.js";
import type { Payment } from "./entities.js";
import type { Result } from "./result.js";
import { parseWith } from "./validate.js";

// The payment document of F-16 (architecture §3, decision 43): the F-04
// `Payment` stored in the `bookings` container with `type: "payment"`. A
// deposit, a refund, the final balance (F-19) or a restoring fee (F-21); the
// Stripe event id and the Checkout Session id are its idempotency keys.
// The amount is the one recorded when the payment was made.

export interface PaymentDocument extends Omit<Payment, "at" | "kind"> {
  readonly type: "payment";
  readonly kind: "deposit" | "refund" | "balance" | "restoring";
  readonly at: DocumentTime;
  /** Ids of the verified Stripe events already applied to this payment. */
  readonly stripeEventIds: readonly string[];
  /** F-21: a restoring payment that changed nothing and is owed back, with the reason (AC-027). */
  readonly needsRefund?: "gallery_open" | "photos_deleted" | undefined;
  readonly createdAt: DocumentTime;
  readonly updatedAt: DocumentTime;
}

const optionalText = z.string({ error: missingOr("invalid_input") }).optional();

export const paymentDocumentSchema = z.object(
  {
    id: text,
    type: documentType("payment"),
    bookingId: text,
    kind: z.enum(
      ["deposit", "refund", "balance", "restoring"],
      "invalid_input",
    ),
    stripeCheckoutSessionId: optionalText,
    stripePaymentIntentId: optionalText,
    stripeRefundId: optionalText,
    stripeEventIds: z.array(text, { error: missingOr("invalid_input") }),
    needsRefund: z
      .enum(["gallery_open", "photos_deleted"], "invalid_input")
      .optional(),
    amountCents: z
      .number({ error: missingOr("invalid_amount") })
      .refine((value) => Number.isSafeInteger(value) && value > 0, {
        error: "invalid_amount",
      }),
    status: z.enum(["pending", "succeeded", "failed"], "invalid_input"),
    at: documentTime,
    createdAt: documentTime,
    updatedAt: documentTime,
  },
  "required",
);

/** Checks the shape of a stored payment document. */
export function validatePaymentDocument(
  input: unknown,
): Result<PaymentDocument> {
  return parseWith(paymentDocumentSchema, input) as Result<PaymentDocument>;
}
