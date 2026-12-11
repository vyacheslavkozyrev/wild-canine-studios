import { z } from "zod";
import { addDays } from "./calendar.js";
import type { DocumentTime } from "./content-documents.js";
import {
  documentTime,
  documentType,
  missingOr,
  text,
} from "./document-schema.js";
import type { Payout, ReferralShare, Referrer } from "./entities.js";
import { isWholeCents, isWholePercent } from "./money.js";
import { validateReferralCode } from "./referral.js";
import type { Result } from "./result.js";
import { isPositiveWhole, parseWith } from "./validate.js";

// The referral documents of F-13 (architecture decision 30): the F-04
// `Referrer`, `ReferralShare` and `Payout` with the document's `type` and
// `updatedAt`, and the rules for what the photographer enters. An error names
// the field in its path and a code, never the value.

export interface ReferrerDocument extends Referrer {
  readonly type: "referrer";
  readonly updatedAt: DocumentTime;
}

/** A share earned for a booking; append only (F-13 D4). */
export interface ReferralShareDocument extends Omit<ReferralShare, "earnedAt"> {
  readonly type: "referralShare";
  readonly earnedAt: DocumentTime;
  readonly updatedAt: DocumentTime;
}

/** A payout recorded outside the site; append only (F-13 D4). */
export interface PayoutDocument extends Omit<Payout, "paidAt"> {
  readonly type: "payout";
  /** The day paid, `YYYY-MM-DD`. */
  readonly paidAt: string;
  readonly updatedAt: DocumentTime;
}

/** What the photographer enters for a referrer; the id is not. */
export interface ReferrerInput {
  readonly name: string;
  readonly contact: string;
  readonly code: string;
  readonly sharePercent: number;
  readonly active: boolean;
}

/** What the photographer enters for a payout. */
export interface PayoutInput {
  readonly date: string;
  readonly amountCents: number;
  readonly note?: string;
}

const NOTE_MAX = 500;

const raw = z.string("required");
const percent = z.custom<number>(isWholePercent, {
  error: (issue) =>
    issue.input === undefined ? "required" : "invalid_percent",
});
const amount = z.custom<number>(isPositiveWhole, {
  error: (issue) => (issue.input === undefined ? "required" : "invalid_amount"),
});
const flag = z.boolean({ error: missingOr("invalid_input") });

/** The code's format only; its uniqueness is checked against the stored referrers. */
const code = raw.superRefine((value, ctx) => {
  const checked = validateReferralCode(value, []);
  if (!checked.ok)
    ctx.addIssue({ code: "custom", message: checked.error.code });
});

const day = raw.refine((value) => addDays(value, 0).ok, "invalid_date");

export const referrerInputSchema = z.object(
  { name: text, contact: text, code, sharePercent: percent, active: flag },
  "required",
);

export const payoutInputSchema = z.object(
  {
    date: day,
    amountCents: amount,
    note: z
      .string({ error: missingOr("invalid_input") })
      .trim()
      .max(NOTE_MAX, "too_long")
      .optional()
      .transform((value) => (value === "" ? undefined : value)),
  },
  "required",
);

export const referrerDocumentSchema = z.object(
  {
    id: text,
    type: documentType("referrer"),
    name: text,
    contact: text,
    code,
    sharePercent: percent,
    active: flag,
    updatedAt: documentTime,
  },
  "required",
);

export const referralShareDocumentSchema = z.object(
  {
    id: text,
    type: documentType("referralShare"),
    referrerId: text,
    bookingId: text,
    amountCents: z.custom<number>(isWholeCents, {
      error: (issue) =>
        issue.input === undefined ? "required" : "invalid_amount",
    }),
    earnedAt: documentTime,
    updatedAt: documentTime,
  },
  "required",
);

export const payoutDocumentSchema = z.object(
  {
    id: text,
    type: documentType("payout"),
    referrerId: text,
    amountCents: amount,
    paidAt: day,
    note: z.string({ error: missingOr("invalid_input") }).optional(),
    updatedAt: documentTime,
  },
  "required",
);

/** Checks what the photographer enters for a referrer. */
export function validateReferrerInput(input: unknown): Result<ReferrerInput> {
  return parseWith(referrerInputSchema, input);
}

/** Checks what the photographer enters for a payout. */
export function validatePayoutInput(input: unknown): Result<PayoutInput> {
  return parseWith(payoutInputSchema, input) as Result<PayoutInput>;
}

/** Checks the shape of a stored referrer document. */
export function validateReferrerDocument(
  input: unknown,
): Result<ReferrerDocument> {
  return parseWith(referrerDocumentSchema, input);
}

/** Checks the shape of a stored referral share document. */
export function validateReferralShareDocument(
  input: unknown,
): Result<ReferralShareDocument> {
  return parseWith(referralShareDocumentSchema, input);
}

/** Checks the shape of a stored payout document. */
export function validatePayoutDocument(input: unknown): Result<PayoutDocument> {
  return parseWith(payoutDocumentSchema, input) as Result<PayoutDocument>;
}
