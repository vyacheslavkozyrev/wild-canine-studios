import { describe, expect, it } from "vitest";
import { createRequestGuard } from "../src/booking/request-guard";

function clock(start = Date.parse("2026-12-10T12:00:00Z")) {
  let time = start;
  return {
    now: () => new Date(time),
    advance: (ms: number) => {
      time += ms;
    },
  };
}

const minute = 60 * 1000;

describe("request guard", () => {
  it("F-14 AC-035 refuses the sixth request from one address in an hour", () => {
    const c = clock();
    const guard = createRequestGuard<string>(c.now);
    for (let i = 0; i < 5; i += 1)
      expect(guard.checkRequest("203.0.113.9")).toEqual({ ok: true });
    expect(guard.checkRequest("203.0.113.9")).toEqual({
      ok: false,
      error: "rate_limited",
    });
  });

  it("F-14 AC-035 does not extend the hour when a request is refused", () => {
    const c = clock();
    const guard = createRequestGuard<string>(c.now);
    for (let i = 0; i < 5; i += 1) guard.checkRequest("203.0.113.9");
    c.advance(30 * minute);
    expect(guard.checkRequest("203.0.113.9").ok).toBe(false);
    c.advance(30 * minute);
    expect(guard.checkRequest("203.0.113.9")).toEqual({ ok: true });
  });

  it("F-14 AC-035 counts per address", () => {
    const guard = createRequestGuard<string>(clock().now);
    for (let i = 0; i < 5; i += 1) guard.checkRequest("203.0.113.9");
    expect(guard.checkRequest("203.0.113.10")).toEqual({ ok: true });
  });

  it("F-14 AC-035 resets after the hour", () => {
    const c = clock();
    const guard = createRequestGuard<string>(c.now);
    for (let i = 0; i < 6; i += 1) guard.checkRequest("203.0.113.9");
    c.advance(59 * minute);
    expect(guard.checkRequest("203.0.113.9").ok).toBe(false);
    c.advance(minute);
    expect(guard.checkRequest("203.0.113.9")).toEqual({ ok: true });
  });

  it("F-14 AC-021 limits the referral-code check like the form, with its own count", () => {
    const guard = createRequestGuard<string>(clock().now);
    for (let i = 0; i < 5; i += 1)
      expect(guard.checkReferralCode("198.51.100.1").ok).toBe(true);
    expect(guard.checkReferralCode("198.51.100.1")).toEqual({
      ok: false,
      error: "rate_limited",
    });
    expect(guard.checkRequest("198.51.100.1")).toEqual({ ok: true });
  });

  it("F-14 AC-027 returns the earlier receipt for an identical request within 10 minutes", () => {
    const c = clock();
    const guard = createRequestGuard<string>(c.now);
    expect(guard.findDuplicate("fp")).toBeUndefined();
    guard.rememberReceipt("fp", "receipt-1");
    c.advance(9 * minute);
    expect(guard.findDuplicate("fp")).toBe("receipt-1");
    expect(guard.findDuplicate("other")).toBeUndefined();
  });

  it("F-14 AC-027 keeps the first receipt of a fingerprint when asked again within the window", () => {
    const c = clock();
    const guard = createRequestGuard<string>(c.now);
    guard.rememberReceipt("fp", "receipt-1");
    c.advance(5 * minute);
    expect(guard.findDuplicate("fp")).toBe("receipt-1");
    c.advance(5 * minute);
    expect(guard.findDuplicate("fp")).toBeUndefined();
    guard.rememberReceipt("fp", "receipt-2");
    expect(guard.findDuplicate("fp")).toBe("receipt-2");
  });

  it("F-14 AC-027 forgets the receipt after 10 minutes", () => {
    const c = clock();
    const guard = createRequestGuard<string>(c.now);
    guard.rememberReceipt("fp", "receipt-1");
    c.advance(10 * minute);
    expect(guard.findDuplicate("fp")).toBeUndefined();
  });
});
