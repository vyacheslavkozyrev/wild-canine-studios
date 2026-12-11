import { z } from "zod";
import type { Instant } from "../entities.js";
import { validateReferralCode, normalizeReferralCode } from "../referral.js";
import { releaseChoicesSchema } from "../release.js";
import type { Result } from "../result.js";
import { parseWith } from "../validate.js";
import { clientSignatureSchema } from "./signature.js";

export const BOOKING_LIMITS = {
  id: 100,
  name: 100,
  email: 254,
  phone: 20,
  location: 300,
  petField: 60,
  pets: 10,
  longText: 2000,
  preferredTimes: 3,
  childName: 50,
  children: 10,
  otherAdults: 10,
} as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?(?:[ ().-]*\d){7,}[ ().-]*$/;
const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d$/;

const text = (max: number) =>
  z.string("required").trim().min(1, "required").max(max, "too_long");

const email = z
  .string("required")
  .trim()
  .min(1, "required")
  .max(BOOKING_LIMITS.email, "too_long")
  .regex(EMAIL, "invalid_email");

const person = z.object({ name: text(BOOKING_LIMITS.name), email });

const pet = z.object({
  name: text(BOOKING_LIMITS.petField),
  breed: text(BOOKING_LIMITS.petField),
  age: text(BOOKING_LIMITS.petField),
});

const list = <T extends z.ZodType>(item: T, max: number) =>
  z.array(item, "invalid_input").max(max, "invalid_count");

const referralCode = z
  .string("referral_code_invalid")
  .refine((code) => validateReferralCode(code, []).ok, "referral_code_invalid")
  .transform(normalizeReferralCode);

/**
 * The booking request schema; preferred times must be after `now`. Exactly
 * one date choice is given: whether the service takes preferred times or a
 * holiday slot is checked with the service (`checkServiceRequest`).
 */
export function bookingRequestSchema(now: Instant) {
  const preferredTime = z.iso
    .datetime({ offset: true, error: "invalid_time" })
    .transform((value) => new Date(value))
    .refine((time) => time > now, "time_in_past");

  return z
    .object({
      serviceId: text(BOOKING_LIMITS.id),
      client: person.extend({
        phone: text(BOOKING_LIMITS.phone).regex(PHONE, "invalid_phone"),
      }),
      location: text(BOOKING_LIMITS.location),
      pets: list(pet, BOOKING_LIMITS.pets).min(1, "invalid_count"),
      concerns: text(BOOKING_LIMITS.longText).optional(),
      notes: text(BOOKING_LIMITS.longText).optional(),
      preferredTimes: list(preferredTime, BOOKING_LIMITS.preferredTimes)
        .min(1, "invalid_count")
        .optional(),
      holidaySlot: z
        .object({
          holidayDateId: text(BOOKING_LIMITS.id),
          startTime: z
            .string("invalid_time")
            .regex(TIME_OF_DAY, "invalid_time"),
        })
        .optional(),
      release: releaseChoicesSchema,
      signature: clientSignatureSchema,
      childrenFirstNames: list(
        text(BOOKING_LIMITS.childName),
        BOOKING_LIMITS.children,
      ).default([]),
      otherAdults: list(person, BOOKING_LIMITS.otherAdults).default([]),
      referralCode: referralCode.optional(),
      language: z.enum(["en", "es"], "invalid_language"),
      adultConfirmed: z.literal(true, "age_not_confirmed"),
    })
    .superRefine((request, ctx) => {
      const hasTimes = request.preferredTimes !== undefined;
      const hasSlot = request.holidaySlot !== undefined;
      if (hasTimes === hasSlot) {
        ctx.addIssue({
          code: "custom",
          message: hasTimes ? "date_choice_conflict" : "date_choice_required",
          path: ["preferredTimes"],
        });
      }
    })
    .transform(({ preferredTimes, ...request }) => ({
      ...request,
      preferredTimes: preferredTimes ?? [],
    }));
}

export type BookingRequest = z.output<ReturnType<typeof bookingRequestSchema>>;

/** Validates a booking request received at `now`. */
export function validateBookingRequest(
  input: unknown,
  now: Instant,
): Result<BookingRequest> {
  return parseWith(bookingRequestSchema(now), input);
}
