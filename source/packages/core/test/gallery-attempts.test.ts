import { describe, expect, it } from "vitest";
import { decideAttempt } from "../src/gallery-attempts";

const t = (minute: number, second = 0) =>
  new Date(Date.UTC(2026, 0, 1, 10, minute, second));

describe("F-18 AC-019 attempt limit", () => {
  it("allows fewer than 5 wrong tries", () => {
    expect(decideAttempt([t(0), t(1), t(2), t(3)], t(4))).toEqual({
      allowed: true,
    });
    expect(decideAttempt([], t(4))).toEqual({ allowed: true });
  });

  it("locks at 5 tries and gives the time left until the oldest leaves", () => {
    const tries = [t(0), t(1), t(2), t(3), t(4)];
    expect(decideAttempt(tries, t(5))).toEqual({
      allowed: false,
      retryAfterSeconds: 10 * 60,
    });
  });

  it("allows again once the oldest try is 15 minutes old", () => {
    const tries = [t(0), t(1), t(2), t(3), t(4)];
    expect(decideAttempt(tries, t(14, 59))).toMatchObject({ allowed: false });
    expect(decideAttempt(tries, t(15))).toEqual({ allowed: true });
  });

  it("ignores tries older than the window", () => {
    const tries = [t(0), t(1), t(2), t(20), t(21), t(22)];
    expect(decideAttempt(tries, t(23))).toEqual({ allowed: true });
  });

  it("is unaffected by the order of the list", () => {
    const tries = [t(4), t(0), t(3), t(1), t(2)];
    expect(decideAttempt(tries, t(5))).toMatchObject({
      allowed: false,
      retryAfterSeconds: 600,
    });
  });
});

describe("F-18 AC-022 the decision uses only the given tries and clock", () => {
  it("counts only the tries it is given, with the passed clock", () => {
    const tries = [t(0), t(0), t(0), t(0), t(0)];
    const a = decideAttempt(tries, t(1));
    const b = decideAttempt(tries, t(1));
    expect(a).toEqual(b);
    expect(a).toEqual({ allowed: false, retryAfterSeconds: 14 * 60 });
  });
});

describe("F-18 AC-019 more than 5 tries in the window", () => {
  it("lets the window end when the 5th newest leaves", () => {
    const tries = [t(0), t(1), t(2), t(3), t(4), t(5), t(6)];
    expect(decideAttempt(tries, t(7))).toEqual({
      allowed: false,
      retryAfterSeconds: 10 * 60,
    });
  });
});
