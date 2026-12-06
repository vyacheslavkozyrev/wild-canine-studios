/** Why a Google profile may not sign in to the admin area (F-08 D1, AC-002). */
export const ADMIN_SIGN_IN_REFUSALS = [
  "allow_list_empty",
  "email_missing",
  "email_not_verified",
  "not_allowed",
] as const;

export type AdminSignInRefusal = (typeof ADMIN_SIGN_IN_REFUSALS)[number];

export type AdminSignInDecision =
  | { readonly accepted: true }
  | { readonly accepted: false; readonly reason: AdminSignInRefusal };

export interface AdminSignInInput {
  /** The profile's `email`, as given by Google (outside input). */
  readonly email: unknown;
  /** The profile's `email_verified`; only the boolean `true` counts. */
  readonly emailVerified: unknown;
  /** The allowed address (`ADMIN_EMAIL`), passed in by the caller. */
  readonly allowedEmail: string | undefined;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Decides whether a Google profile may sign in: only a verified email equal
 * to the allowed address, ignoring case and surrounding spaces. A refusal
 * carries its reason code only, never an address (F-08 AC-002, AC-006).
 */
export function adminSignInDecision(
  input: AdminSignInInput,
): AdminSignInDecision {
  const allowed =
    input.allowedEmail === undefined ? "" : normalizeEmail(input.allowedEmail);
  if (allowed === "") return { accepted: false, reason: "allow_list_empty" };
  const email =
    typeof input.email === "string" ? normalizeEmail(input.email) : "";
  if (email === "") return { accepted: false, reason: "email_missing" };
  if (input.emailVerified !== true) {
    return { accepted: false, reason: "email_not_verified" };
  }
  return email === allowed
    ? { accepted: true }
    : { accepted: false, reason: "not_allowed" };
}
