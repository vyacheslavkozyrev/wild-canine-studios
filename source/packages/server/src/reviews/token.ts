import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

// Review tokens (F-22 AC-001, AC-043). A token is random and goes only into
// the link emailed to the client; the stored review keeps its hash. The
// randomness lives here, never in `core`. A token is never logged.

export interface ReviewToken {
  /** The secret for the link. Never stored, never logged. */
  readonly token: string;
  /** What the review stores. */
  readonly hash: string;
}

/** The hash a review stores for a token: SHA-256 as hexadecimal. */
export function hashReviewToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** A new random token (256 bits, URL-safe) with its hash. */
export function newReviewToken(): ReviewToken {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashReviewToken(token) };
}

/** Whether a presented token matches a stored hash, compared in constant time. */
export function reviewTokenMatches(token: string, storedHash: string): boolean {
  const presented = Buffer.from(hashReviewToken(token), "utf8");
  const stored = Buffer.from(storedHash, "utf8");
  return (
    presented.length === stored.length && timingSafeEqual(presented, stored)
  );
}

/**
 * The page the client opens to leave a review; the Spanish site has its own
 * path. The origin is `siteUrl` when given, else `SITE_URL`; without either
 * there is no link (`undefined`).
 */
export function reviewLink(
  token: string,
  locale: "en" | "es",
  siteUrl?: string,
): string | undefined {
  const origin = (siteUrl ?? process.env["SITE_URL"] ?? "")
    .trim()
    .replace(/\/+$/, "");
  if (origin === "") return undefined;
  return `${origin}${locale === "es" ? "/es" : ""}/review/${token}`;
}
