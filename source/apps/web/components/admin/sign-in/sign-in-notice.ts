import { signInErrorCode } from "../../../auth/config";
import { SIGNED_OUT_STATUS } from "../../../auth/paths";

/** The message band of the sign-in page (screens 01, 02). */
export type SignInNotice = "signedOut" | "refused" | "failed";

/** A query parameter's one value; a repeated parameter counts by its first. */
export function firstValue(
  value: string | readonly string[] | undefined,
): string | undefined {
  return typeof value === "string" ? value : value?.[0];
}

/**
 * The message the sign-in page shows: Auth.js's `error` first (`refused` or
 * `failed`, AC-003), then "You're signed out." after "Sign out" (AC-015),
 * otherwise none.
 */
export function signInNotice(
  error: string | undefined,
  status: string | undefined,
): SignInNotice | null {
  const code = signInErrorCode(error);
  if (code !== null) return code;
  return status === SIGNED_OUT_STATUS ? "signedOut" : null;
}
