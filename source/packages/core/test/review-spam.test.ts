import { describe, expect, it } from "vitest";
import {
  decideSubmitAttempt,
  isFormTooFast,
  isHoneypotFilled,
} from "../src/review-spam";

const t = (minute: number, second = 0) =>
  new Date(Date.UTC(2026, 0, 1, 10, minute, second));

describe("F-22 AC-017 spam rules", () => {
  it.each([
    [t(0, 0), t(0, 4), true],
    [t(0, 0), t(0, 5), false],
    [t(0, 0), t(3), false],
    [t(1), t(0), true],
  ])("form too fast: opened %s, sent %s -> %s", (opened, now, expected) => {
    expect(isFormTooFast(opened, now)).toBe(expected);
  });

  it.each([
    ["bot", true],
    ["  ", false],
    ["", false],
    [null, false],
    [undefined, false],
  ])("honeypot %j -> %s", (value, expected) => {
    expect(isHoneypotFilled(value)).toBe(expected);
  });
});

describe("F-22 AC-018 submit limit", () => {
  const five = [t(0), t(1), t(2), t(3), t(4)];

  it("allows fewer than 5 submits", () => {
    expect(decideSubmitAttempt([], t(5))).toEqual({ allowed: true });
    expect(decideSubmitAttempt(five.slice(1), t(5))).toEqual({ allowed: true });
  });

  it("refuses at 5 and gives the time left", () => {
    expect(decideSubmitAttempt(five, t(5))).toEqual({
      allowed: false,
      retryAfterSeconds: 10 * 60,
    });
  });

  it("allows again when the oldest leaves the window", () => {
    expect(decideSubmitAttempt(five, t(14, 59))).toMatchObject({
      allowed: false,
    });
    expect(
      decideSubmitAttempt([...five], new Date(t(0).getTime() + 15 * 60_000)),
    ).toEqual({ allowed: true });
  });

  it("ignores old submits", () => {
    const old = [t(0), t(1), t(2), t(3), t(4)];
    expect(
      decideSubmitAttempt(old, new Date(t(0).getTime() + 2 * 3_600_000)),
    ).toEqual({ allowed: true });
  });
});
