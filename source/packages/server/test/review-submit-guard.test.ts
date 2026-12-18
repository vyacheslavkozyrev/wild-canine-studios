import { describe, expect, it } from "vitest";
import {
  checkFormTiming,
  createReviewSubmitGuard,
  signFormOpened,
} from "../src/index";

const SECRET = "test-secret";

function setup(max?: number) {
  let time = new Date("2027-01-10T10:00:00Z").getTime();
  const guard = createReviewSubmitGuard(() => new Date(time), max);
  return {
    guard,
    advance(ms: number) {
      time += ms;
    },
  };
}

type Guard = ReturnType<typeof setup>["guard"];

function submit(
  guard: Guard,
  token: string,
  address: string | undefined,
  n: number,
) {
  for (let i = 0; i < n; i += 1) guard.record(token, address);
}

describe("F-22 submit guard", () => {
  it("F-22 AC-018 refuses the 6th submit on a link with the time left", () => {
    const { guard, advance } = setup();
    submit(guard, "t1", "1.1.1.1", 5);
    advance(60_000);
    const decision = guard.check("t1", "1.1.1.1");
    expect(decision).toEqual({ allowed: false, retryAfterSeconds: 840 });
  });

  it("F-22 AC-018 allows again after the window", () => {
    const { guard, advance } = setup();
    submit(guard, "t1", "1.1.1.1", 5);
    advance(15 * 60_000 + 1000);
    expect(guard.check("t1", "1.1.1.1")).toEqual({ allowed: true });
  });

  it("F-22 AC-018 limits an address across different links", () => {
    const { guard } = setup();
    for (let i = 0; i < 5; i += 1) guard.record(`t${i}`, "2.2.2.2");
    expect(guard.check("fresh", "2.2.2.2").allowed).toBe(false);
    expect(guard.check("fresh", "3.3.3.3").allowed).toBe(true);
  });

  it("F-22 AC-018 limits only the link when the address is missing", () => {
    const { guard } = setup();
    submit(guard, "t1", undefined, 5);
    expect(guard.check("t1", undefined).allowed).toBe(false);
    expect(guard.check("t2", undefined).allowed).toBe(true);
  });

  it("F-22 AC-018 keeps the table bounded by dropping the oldest entry", () => {
    const { guard } = setup(2);
    submit(guard, "a", undefined, 5);
    guard.record("b", undefined);
    guard.record("c", undefined);
    expect(guard.check("a", undefined).allowed).toBe(true);
  });
});

describe("F-22 form timing", () => {
  const opened = new Date("2027-01-10T10:00:00Z");

  it("F-22 AC-017 refuses a form sent too fast", () => {
    const stamp = signFormOpened(opened, SECRET);
    expect(
      checkFormTiming(stamp, SECRET, new Date(opened.getTime() + 2000)),
    ).toBe("too_fast");
  });

  it("F-22 AC-017 accepts a form open long enough", () => {
    const stamp = signFormOpened(opened, SECRET);
    expect(
      checkFormTiming(stamp, SECRET, new Date(opened.getTime() + 20_000)),
    ).toBe("ok");
  });

  it("F-22 AC-017 treats a missing, forged or other-secret stamp as invalid", () => {
    const now = new Date(opened.getTime() + 20_000);
    const stamp = signFormOpened(opened, SECRET);
    expect(checkFormTiming(undefined, SECRET, now)).toBe("invalid");
    expect(checkFormTiming("garbage", SECRET, now)).toBe("invalid");
    expect(checkFormTiming(stamp, "other", now)).toBe("invalid");
  });
});
