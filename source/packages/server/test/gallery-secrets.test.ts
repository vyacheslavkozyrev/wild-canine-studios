import { describe, expect, it } from "vitest";
import {
  GALLERY_COOKIE_NAME,
  deriveLinkToken,
  hashSecret,
  readUnlock,
  signUnlock,
  verifySecret,
} from "../src/index";

const key = "test-signing-key";
const now = new Date("2027-01-10T10:00:00Z");
const far = new Date("2027-03-10T10:00:00Z");
const path = "/en/gallery/abc";

function cookie(closesAt = far, passwordVersion = 1) {
  const made = signUnlock(
    { bookingId: "bk-1", passwordVersion, closesAt, path },
    key,
    now,
  );
  if (!made) throw new Error("no cookie");
  return made;
}

describe("F-18 AC-014 secrets are hashed and compared in constant time", () => {
  it("F-18 AC-014 verifies a token against its plain hash", () => {
    const hash = hashSecret("token-value");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain("token-value");
    expect(verifySecret("token-value", hash)).toBe(true);
    expect(verifySecret("token-valuf", hash)).toBe(false);
  });

  it("F-18 AC-014 verifies a password against its salted hash", () => {
    const salt = new Uint8Array(16).fill(7);
    const hash = hashSecret("ABCD2345", salt);
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(hash).not.toContain("ABCD2345");
    expect(verifySecret("ABCD2345", hash)).toBe(true);
    expect(verifySecret("ABCD2346", hash)).toBe(false);
    expect(hashSecret("ABCD2345", new Uint8Array(16).fill(8))).not.toBe(hash);
  });

  it.each([
    "",
    "scrypt",
    "scrypt$zz$zz",
    "scrypt$00$00",
    "scrypt$00$00$00",
    "not a hash",
  ])("F-18 AC-014 treats the malformed hash %j as a mismatch", (stored) => {
    expect(verifySecret("ABCD2345", stored)).toBe(false);
  });
});

describe("F-18 AC-015 the unlock cookie", () => {
  it("F-18 AC-015 is HttpOnly, Secure, SameSite=Lax and scoped to the path", () => {
    const made = cookie();
    expect(made).toMatchObject({
      name: GALLERY_COOKIE_NAME,
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path,
    });
  });

  it("F-18 AC-015 holds a signed value, not the password", () => {
    const made = cookie();
    expect(
      Buffer.from(made.value.split(".")[0] ?? "", "base64url").toString(),
    ).not.toMatch(/[A-Z2-9]{8}/);
    expect(
      readUnlock(
        made.value,
        key,
        { bookingId: "bk-1", passwordVersion: 1 },
        now,
      ),
    ).toBe(true);
  });

  it("F-18 AC-015 lasts 12 hours at most", () => {
    expect(cookie().expires.getTime() - now.getTime()).toBe(12 * 3_600_000);
  });

  it("F-18 AC-015 never lasts past the close date", () => {
    const closes = new Date("2027-01-10T14:00:00Z");
    expect(cookie(closes).expires.getTime()).toBe(closes.getTime());
  });

  it("F-18 AC-015 is not made once the gallery is closed", () => {
    expect(
      signUnlock(
        { bookingId: "bk-1", passwordVersion: 1, closesAt: now, path },
        key,
        now,
      ),
    ).toBeUndefined();
  });

  it("F-18 AC-015 stops working after the password version changes", () => {
    const made = cookie();
    expect(
      readUnlock(
        made.value,
        key,
        { bookingId: "bk-1", passwordVersion: 2 },
        now,
      ),
    ).toBe(false);
  });

  it("F-18 AC-015 stops working at its expiry", () => {
    const made = cookie();
    const expected = { bookingId: "bk-1", passwordVersion: 1 };
    expect(
      readUnlock(
        made.value,
        key,
        expected,
        new Date(made.expires.getTime() - 1),
      ),
    ).toBe(true);
    expect(readUnlock(made.value, key, expected, made.expires)).toBe(false);
  });

  it("F-18 AC-015 does not open another booking", () => {
    expect(
      readUnlock(
        cookie().value,
        key,
        { bookingId: "bk-2", passwordVersion: 1 },
        now,
      ),
    ).toBe(false);
  });

  it("F-18 AC-015 rejects a wrong key, a tampered or a malformed value", () => {
    const made = cookie();
    const expected = { bookingId: "bk-1", passwordVersion: 1 };
    const [body = "", mac = ""] = made.value.split(".");
    const forged = Buffer.from(
      JSON.stringify({ b: "bk-1", v: 1, e: far.getTime() * 2 }),
    ).toString("base64url");
    expect(readUnlock(made.value, "other-key", expected, now)).toBe(false);
    expect(readUnlock(`${forged}.${mac}`, key, expected, now)).toBe(false);
    expect(readUnlock(`${body}.`, key, expected, now)).toBe(false);
    expect(readUnlock(`${body}.${mac}.x`, key, expected, now)).toBe(false);
    expect(readUnlock("nonsense", key, expected, now)).toBe(false);
    expect(readUnlock("", key, expected, now)).toBe(false);
    expect(readUnlock(undefined, key, expected, now)).toBe(false);
  });
});

describe("deriveLinkToken", () => {
  it("F-18 AC-004 is the same for the same booking and secret", () => {
    expect(deriveLinkToken("b1", "s")).toBe(deriveLinkToken("b1", "s"));
  });

  it("F-18 AC-004 differs per booking and per secret", () => {
    const base = deriveLinkToken("b1", "s");
    expect(deriveLinkToken("b2", "s")).not.toBe(base);
    expect(deriveLinkToken("b1", "t")).not.toBe(base);
  });

  it("F-18 AC-004 is URL-safe and 43 characters long", () => {
    expect(deriveLinkToken("booking/1+x", "s")).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});
