import {
  createHash,
  createHmac,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";

const SALTED_PREFIX = "scrypt";
const KEY_BYTES = 32;

function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function sameText(a: string, b: string): boolean {
  const left = createHash("sha256").update(a, "utf8").digest();
  const right = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(left, right);
}

/**
 * Hashes a secret for storage. Without a salt (the link token, which is long and random and
 * is looked up by its hash) the result is the SHA-256 hex. With a salt (the password, which
 * is short) it is a salted scrypt hash, `scrypt$<salt hex>$<hash hex>`. The caller passes
 * the salt bytes in; nothing here is random or logged.
 */
export function hashSecret(secret: string, salt?: Uint8Array): string {
  if (salt === undefined) return sha256Hex(secret);
  const hash = scryptSync(secret, salt, KEY_BYTES);
  return `${SALTED_PREFIX}$${Buffer.from(salt).toString("hex")}$${hash.toString("hex")}`;
}

/** Compares a secret with its stored hash in constant time; any malformed hash is a mismatch. */
export function verifySecret(secret: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts[0] === SALTED_PREFIX && parts.length === 3) {
    const [, saltHex = "", hashHex = ""] = parts;
    if (!/^[0-9a-f]+$/.test(saltHex) || !/^[0-9a-f]+$/.test(hashHex))
      return false;
    const expected = Buffer.from(hashHex, "hex");
    if (expected.length !== KEY_BYTES) return false;
    const actual = scryptSync(secret, Buffer.from(saltHex, "hex"), KEY_BYTES);
    return timingSafeEqual(actual, expected);
  }
  return sameText(sha256Hex(secret), stored);
}

/**
 * The link token of a gallery: the base64url HMAC-SHA256 of the booking id with the secret
 * (`GALLERY_COOKIE_SECRET`, passed in by the caller). The same booking and secret always give
 * the same token, so the link can be shown and mailed again; only its hash is stored, and a
 * changed secret gives a different token that no longer matches.
 */
export function deriveLinkToken(bookingId: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(bookingId, "utf8")
    .digest("base64url");
}
