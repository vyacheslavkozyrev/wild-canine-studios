import { createHash, randomBytes } from "node:crypto";

// Signing tokens (F-15 AC-014). A token is random and goes only into the link
// sent to the adult; the stored request keeps its hash. The randomness lives
// here, never in `core`. A token is never logged.

export interface SigningToken {
  /** The secret for the link. Never stored, never logged. */
  readonly token: string;
  /** What the signature request stores. */
  readonly hash: string;
}

/** The hash a request stores for a token: SHA-256 as hexadecimal. */
export function hashSigningToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** A new random token (256 bits, URL-safe) with its hash. */
export function newSigningToken(): SigningToken {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashSigningToken(token) };
}
