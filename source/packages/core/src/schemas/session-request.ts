import { z } from "zod";
import { validatePreferredChoices } from "../preferred-choices";
import { normalizeReferralCode, validateReferralCode } from "../referral";
import type { Result } from "../result";
import { parseWith } from "../validate";

/** Field limits of the F-14 session request (F-14 D4). */
export const SESSION_REQUEST_LIMITS = {
  id: 100,
  name: 100,
  email: 254,
  phoneDigitsMin: 7,
  phoneDigitsMax: 20,
  phoneText: 40,
  location: 200,
  pets: 5,
  petName: 60,
  petBreed: 60,
  petAge: 40,
  longText: 1000,
} as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_CHARS = /^\+?[\d ().-]+$/;
const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d$/;

const text = (max: number) =>
  z.string("required").trim().min(1, "required").max(max, "too_long");

const optionalText = (max: number) =>
  z
    .string("invalid_input")
    .trim()
    .max(max, "too_long")
    .optional()
    .transform((value) => (value === "" ? undefined : value));

const email = z
  .string("required")
  .trim()
  .min(1, "required")
  .max(SESSION_REQUEST_LIMITS.email, "too_long")
  .regex(EMAIL, "invalid_email");

const phone = z
  .string("required")
  .trim()
  .min(1, "required")
  .max(SESSION_REQUEST_LIMITS.phoneText, "invalid_phone")
  .refine((value) => {
    const digits = value.replace(/\D/g, "").length;
    return (
      PHONE_CHARS.test(value) &&
      digits >= SESSION_REQUEST_LIMITS.phoneDigitsMin &&
      digits <= SESSION_REQUEST_LIMITS.phoneDigitsMax
    );
  }, "invalid_phone");

const pet = z.strictObject(
  {
    name: text(SESSION_REQUEST_LIMITS.petName),
    breed: text(SESSION_REQUEST_LIMITS.petBreed),
    age: text(SESSION_REQUEST_LIMITS.petAge),
  },
  { error: unknownField },
);

// An empty referral field is the same as none (F-14 AC-018).
const referralCode = z
  .string("referral_code_invalid")
  .trim()
  .optional()
  .transform((code, ctx) => {
    if (code === undefined || code === "") return undefined;
    if (!validateReferralCode(code, []).ok) {
      ctx.addIssue({ code: "custom", message: "referral_code_invalid" });
      return z.NEVER;
    }
    return normalizeReferralCode(code);
  });

function unknownField(issue: { code: string }): string | undefined {
  return issue.code === "unrecognized_keys" ? "unknown_field" : undefined;
}

/**
 * The F-14 session request: date-and-band choices or one holiday slot (exactly
 * one of the two; which one the service takes is checked with the service by
 * `checkServiceRequest`). Separate from F-04's `bookingRequestSchema`, which
 * F-15 extends with the release. Choices are checked against `now`.
 */
export function sessionRequestSchema(now: Date) {
  const preferredChoices = z.unknown().transform((value, ctx) => {
    const checked = validatePreferredChoices(value, now, []);
    if (checked.ok) return checked.value;
    ctx.addIssue({
      code: "custom",
      message: checked.error.code,
      path: [...(checked.error.path ?? [])],
    });
    return z.NEVER;
  });

  return z
    .strictObject(
      {
        serviceId: text(SESSION_REQUEST_LIMITS.id),
        client: z.strictObject(
          {
            name: text(SESSION_REQUEST_LIMITS.name),
            email,
            phone,
          },
          { error: unknownField },
        ),
        location: text(SESSION_REQUEST_LIMITS.location),
        pets: z
          .array(pet, "invalid_input")
          .min(1, "invalid_count")
          .max(SESSION_REQUEST_LIMITS.pets, "invalid_count"),
        concerns: optionalText(SESSION_REQUEST_LIMITS.longText),
        notes: optionalText(SESSION_REQUEST_LIMITS.longText),
        referralCode,
        preferredChoices: preferredChoices.optional(),
        holidaySlot: z
          .strictObject(
            {
              holidayDateId: text(SESSION_REQUEST_LIMITS.id),
              startTime: z
                .string("invalid_time")
                .regex(TIME_OF_DAY, "invalid_time"),
            },
            { error: unknownField },
          )
          .optional(),
        language: z.enum(["en", "es"], "invalid_language"),
        adultConfirmed: z.literal(true, "age_not_confirmed"),
      },
      { error: unknownField },
    )
    .superRefine((request, ctx) => {
      const hasChoices = request.preferredChoices !== undefined;
      const hasSlot = request.holidaySlot !== undefined;
      if (hasChoices === hasSlot) {
        ctx.addIssue({
          code: "custom",
          message: hasChoices ? "date_choice_conflict" : "date_choice_required",
          path: ["preferredChoices"],
        });
      }
    });
}

export type SessionRequest = z.output<ReturnType<typeof sessionRequestSchema>>;

/** Validates a session request received at `now`. */
export function validateSessionRequest(
  input: unknown,
  now: Date,
): Result<SessionRequest> {
  return parseWith(sessionRequestSchema(now), input);
}
