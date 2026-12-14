import { describe, expect, it } from "vitest";
import {
  cookieExpiry,
  GALLERY_PASSWORD_ALPHABET,
  galleryVisibleState,
  normalisePassword,
  passwordFromBytes,
} from "../src/gallery-access";

const d = (iso: string) => new Date(iso);

describe("F-18 AC-006 password from bytes", () => {
  it("has 8 characters from the alphabet without lookalikes", () => {
    expect(GALLERY_PASSWORD_ALPHABET).toHaveLength(32);
    expect(GALLERY_PASSWORD_ALPHABET).not.toMatch(/[0O1lI]/);
    const all = Uint8Array.from({ length: 256 }, (_, i) => i);
    for (let start = 0; start + 8 <= 256; start += 8) {
      const result = passwordFromBytes(all.slice(start, start + 8));
      expect(result.ok && result.value).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    }
  });

  it("is a pure function of the bytes", () => {
    const bytes = Uint8Array.from([0, 1, 2, 31, 32, 33, 255, 64]);
    const first = passwordFromBytes(bytes);
    expect(first).toEqual({ ok: true, value: "ABC9AB9A" });
    expect(passwordFromBytes(bytes)).toEqual(first);
  });

  it("refuses fewer than 8 bytes", () => {
    expect(passwordFromBytes(new Uint8Array(7))).toEqual({
      ok: false,
      error: { code: "too_small", path: ["bytes"] },
    });
  });
});

describe("F-18 AC-006 password normalisation", () => {
  it.each([
    ["abcd2345", "ABCD2345"],
    ["  abCD 2345 \n", "ABCD 2345"],
    ["ABCD2345", "ABCD2345"],
  ])("%j becomes %j", (typed, expected) => {
    expect(normalisePassword(typed)).toBe(expected);
  });
});

describe("F-18 AC-016 visible state", () => {
  const published = {
    publishedAt: d("2026-09-15T17:00:00Z"),
    closesAt: d("2026-11-15T05:59:59.999Z"),
  };
  const state = (g: unknown, status: string, now: string) =>
    galleryVisibleState(g as never, { status } as never, d(now));

  it.each([
    [undefined, "in_editing", "2026-09-16T00:00:00Z", "not_published"],
    [{}, "in_editing", "2026-09-16T00:00:00Z", "not_published"],
    [published, "gallery_open", "2026-09-16T00:00:00Z", "open"],
    [published, "delivered", "2026-11-15T05:59:59Z", "open"],
    [published, "gallery_open", "2026-11-15T06:00:00Z", "closed"],
    [published, "closed", "2026-09-16T00:00:00Z", "closed"],
    [
      { ...published, reopenedUntil: d("2026-12-01T05:59:59Z") },
      "gallery_open",
      "2026-11-20T00:00:00Z",
      "open",
    ],
  ])("%#: %s", (gallery, status, now, expected) => {
    expect(state(gallery, status, now)).toEqual({ ok: true, value: expected });
  });

  it("reports an invalid time", () => {
    const result = galleryVisibleState(
      published,
      { status: "gallery_open" },
      new Date("x"),
    );
    expect(result.ok).toBe(false);
  });
});

describe("F-18 AC-015 cookie expiry", () => {
  const closes = d("2026-11-15T05:59:59.999Z");

  it("is 12 hours from now", () => {
    expect(cookieExpiry(d("2026-10-01T10:00:00Z"), closes)).toEqual({
      ok: true,
      value: d("2026-10-01T22:00:00Z"),
    });
  });

  it("never passes the close date", () => {
    expect(cookieExpiry(d("2026-11-15T01:00:00Z"), closes)).toEqual({
      ok: true,
      value: closes,
    });
  });

  it("refuses a closed gallery and invalid times", () => {
    expect(cookieExpiry(closes, closes)).toMatchObject({
      ok: false,
      error: { code: "time_in_past" },
    });
    expect(cookieExpiry(new Date("x"), closes)).toMatchObject({
      ok: false,
      error: { code: "invalid_time" },
    });
    expect(
      cookieExpiry(d("2026-10-01T00:00:00Z"), new Date("x")),
    ).toMatchObject({
      ok: false,
      error: { code: "invalid_time" },
    });
  });
});
