import { z } from "zod";
import type { Instant } from "../entities.js";
import type { Result } from "../result.js";
import { parseWith } from "../validate.js";
import { BOOKING_LIMITS } from "./booking-request.js";

/**
 * The approval of a booking received at `now`: an any-date booking needs an
 * agreed time after `now`; a holiday booking takes its time from the slot.
 */
export function approvalSchema(holiday: boolean, now: Instant) {
  const agreedTime = holiday
    ? z.undefined("agreed_time_not_allowed").optional()
    : z.iso
        .datetime({ offset: true, error: "required" })
        .transform((value) => new Date(value))
        .refine((time) => time > now, "time_in_past");
  return z.object({ agreedTime });
}

export type Approval = { readonly agreedTime?: Instant };

export function validateApproval(
  input: unknown,
  holiday: boolean,
  now: Instant,
): Result<Approval> {
  return parseWith<Approval>(approvalSchema(holiday, now), input);
}

/**
 * A decline with an optional note of at most `max` characters (the shared
 * limit unless the caller's feature sets a tighter one); a blank note counts
 * as none.
 */
export const declineSchemaWith = (max: number = BOOKING_LIMITS.longText) =>
  z.object({
    note: z
      .string("invalid_text")
      .trim()
      .max(max, "too_long")
      .optional()
      .transform((note) => note || undefined),
  });

export const declineSchema = declineSchemaWith();

export type Decline = z.output<typeof declineSchema>;

export function validateDecline(
  input: unknown,
  maxNote: number = BOOKING_LIMITS.longText,
): Result<Decline> {
  return parseWith(declineSchemaWith(maxNote), input);
}

export const CANCELLATION_NOTE_MAX = 500;

/** A cancellation with an optional note; a blank note counts as none. */
export const cancellationSchema = z.object({
  note: z
    .string("invalid_text")
    .trim()
    .max(CANCELLATION_NOTE_MAX, "too_long")
    .optional()
    .transform((note) => note || undefined),
});

export type Cancellation = z.output<typeof cancellationSchema>;

export function validateCancellation(input: unknown): Result<Cancellation> {
  return parseWith(cancellationSchema, input);
}
