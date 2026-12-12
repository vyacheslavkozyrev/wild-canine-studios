import { z } from "zod";
import { addDays } from "./calendar.js";
import { bookingTermsSchema } from "./booking-terms.js";
import type { DocumentTime } from "./content-documents.js";
import {
  documentTime,
  documentType,
  missingOr,
  text,
} from "./document-schema.js";
import type { Booking, Reschedule } from "./entities.js";
import { TIME_BANDS } from "./preferred-choices.js";
import type { Result } from "./result.js";
import { parseWith } from "./validate.js";

// The booking document of F-14 (architecture decision 30): the F-04 `Booking`
// with the document's `type` and `updatedAt`, its instants stored as ISO text.
// An error names the field in its path and a code, never the value.

export interface RescheduleDocument extends Omit<
  Reschedule,
  "at" | "from" | "to"
> {
  readonly at: DocumentTime;
  readonly from: DocumentTime;
  readonly to: DocumentTime;
}

export interface BookingDocument extends Omit<
  Booking,
  "preferredTimes" | "agreedTime" | "depositDeadline" | "reschedules"
> {
  readonly type: "booking";
  readonly preferredTimes: readonly DocumentTime[];
  readonly agreedTime?: DocumentTime;
  readonly depositDeadline?: DocumentTime;
  readonly reschedules: readonly RescheduleDocument[];
  /** Identifies a repeated request for the duplicate window (F-14 D4). */
  readonly fingerprint: string;
  /** SHA-256 of the pay link token (F-16 D1); never the token itself. */
  readonly payTokenHash?: string;
  /** The photographer's optional note of a decline (up to 1000 characters). */
  readonly declineNote?: string;
  /** The optional note of a cancellation (up to 500 characters). */
  readonly cancellationNote?: string;
  readonly createdAt: DocumentTime;
  readonly updatedAt: DocumentTime;
}

const raw = z.string("required");
const day = raw.refine((value) => addDays(value, 0).ok, "invalid_date");
const optionalText = z.string({ error: missingOr("invalid_input") }).optional();
const person = z.object({ name: text, email: text }, "required");
const pet = z.object({ name: text, breed: text, age: text }, "required");

const STATUSES = [
  "requested",
  "awaiting_deposit",
  "declined",
  "confirmed",
  "cancelled_by_client",
  "cancelled_by_studio",
  "in_editing",
  "gallery_open",
  "delivered",
  "closed",
  "expired",
] as const;

export const bookingDocumentSchema = z.object(
  {
    id: text,
    type: documentType("booking"),
    client: z.object({ name: text, email: text, phone: text }, "required"),
    pets: z.array(pet, { error: missingOr("invalid_input") }),
    childrenFirstNames: z.array(raw),
    otherAdults: z.array(person),
    concerns: optionalText,
    location: text,
    preferredTimes: z.array(documentTime),
    preferredChoices: z
      .array(z.object({ date: day, band: z.enum(TIME_BANDS, "invalid_input") }))
      .optional(),
    holidaySlot: z
      .object({ holidayDateId: text, startTime: raw }, "required")
      .optional(),
    agreedTime: documentTime.optional(),
    serviceId: text,
    terms: bookingTermsSchema,
    referral: z
      .object({
        referrerId: text,
        discountPercent: z.number("invalid_percent"),
      })
      .optional(),
    notes: optionalText,
    language: z.enum(["en", "es"], "invalid_input"),
    status: z.enum(STATUSES, "invalid_input"),
    statusBeforeClose: z.enum(["gallery_open", "delivered"]).optional(),
    depositPaymentId: optionalText,
    deliveryDueDate: day.optional(),
    depositDeadline: documentTime.optional(),
    reschedules: z.array(
      z.object({
        at: documentTime,
        from: documentTime,
        to: documentTime,
        reason: z.enum(["client", "weather", "studio"]),
      }),
    ),
    fingerprint: text,
    payTokenHash: optionalText,
    declineNote: z
      .string({ error: missingOr("invalid_text") })
      .max(1000, "invalid_text")
      .optional(),
    cancellationNote: z
      .string({ error: missingOr("invalid_text") })
      .max(500, "invalid_text")
      .optional(),
    createdAt: documentTime,
    updatedAt: documentTime,
  },
  "required",
);

/** Checks the shape of a stored booking document. */
export function validateBookingDocument(
  input: unknown,
): Result<BookingDocument> {
  return parseWith(bookingDocumentSchema, input) as Result<BookingDocument>;
}
