import { z } from "zod";
import type { SignerRole } from "../entities.js";
import type { Result } from "../result.js";
import { parseWith } from "../validate.js";

export const SIGNATURE_NAME_MIN = 2;
export const SIGNATURE_NAME_MAX = 100;
export const TEXT_VERSION_MAX = 20;

/** A typed signature: the full name, the consent box and the text version signed. */
export const signatureSchema = z.object({
  fullName: z
    .string("required")
    .trim()
    .min(1, "required")
    .min(SIGNATURE_NAME_MIN, "invalid_text")
    .max(SIGNATURE_NAME_MAX, "too_long"),
  consent: z.literal(true, "consent_required"),
  textVersion: z
    .string("required")
    .trim()
    .min(1, "required")
    .max(TEXT_VERSION_MAX, "too_long"),
});

/** The client also accepts the session rules when signing. */
export const clientSignatureSchema = signatureSchema.extend({
  rulesAccepted: z.literal(true, "rules_not_accepted"),
});

export type Signature = z.output<typeof signatureSchema>;
export type ClientSignature = z.output<typeof clientSignatureSchema>;

/** Validates the signature of the client (or parent) or of another adult. */
export function validateSignature(
  input: unknown,
  role: SignerRole,
): Result<Signature | ClientSignature> {
  return role === "other_adult"
    ? parseWith(signatureSchema, input)
    : parseWith(clientSignatureSchema, input);
}
