import { describe, expect, it } from "vitest";
import {
  hashReviewToken,
  newReviewToken,
  reviewLink,
  reviewTokenMatches,
} from "../src/reviews/token.js";

describe("review token", () => {
  it("F-22 AC-001 makes a random URL-safe token whose hash is SHA-256 hex", () => {
    const a = newReviewToken();
    const b = newReviewToken();
    expect(a.token).not.toBe(b.token);
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.hash).toBe(hashReviewToken(a.token));
    expect(a.hash).not.toContain(a.token);
  });

  it("F-22 AC-043 matches a token against its stored hash only", () => {
    const { token, hash } = newReviewToken();
    expect(reviewTokenMatches(token, hash)).toBe(true);
    expect(reviewTokenMatches(`${token}x`, hash)).toBe(false);
    expect(reviewTokenMatches("", hash)).toBe(false);
    expect(reviewTokenMatches(token, "")).toBe(false);
    expect(reviewTokenMatches(token, token)).toBe(false);
    expect(reviewTokenMatches(token, hash.slice(0, 10))).toBe(false);
  });
});

describe("reviewLink", () => {
  it.each([
    ["en", "https://example.test/", "https://example.test/review/tok"],
    ["es", "https://example.test", "https://example.test/es/review/tok"],
  ] as const)(
    "F-22 AC-007 builds the %s link holding only the raw token",
    (locale, origin, expected) => {
      expect(reviewLink("tok", locale, origin)).toBe(expected);
    },
  );

  it("F-22 AC-007 reads SITE_URL when no origin is given, and gives none without it", () => {
    const saved = process.env["SITE_URL"];
    try {
      process.env["SITE_URL"] = "http://localhost:3000/";
      expect(reviewLink("tok", "en")).toBe("http://localhost:3000/review/tok");
      delete process.env["SITE_URL"];
      expect(reviewLink("tok", "en")).toBeUndefined();
    } finally {
      if (saved === undefined) delete process.env["SITE_URL"];
      else process.env["SITE_URL"] = saved;
    }
  });
});
