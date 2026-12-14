import { describe, expect, it } from "vitest";
import { createGalleryAttemptGuard } from "../src/index";

function setup(max?: number) {
  let time = new Date("2027-01-10T10:00:00Z").getTime();
  const guard = createGalleryAttemptGuard(() => new Date(time), max);
  return {
    guard,
    advance(ms: number) {
      time += ms;
    },
  };
}

function wrong(
  guard: ReturnType<typeof setup>["guard"],
  token: string,
  address: string | undefined,
  times: number,
) {
  for (let i = 0; i < times; i += 1) guard.recordWrong(token, address);
}

describe("F-18 attempt guard", () => {
  it("F-18 AC-019 refuses the 6th try on a link with the time left", () => {
    const { guard, advance } = setup();
    wrong(guard, "t1", "1.1.1.1", 4);
    expect(guard.check("t1", "1.1.1.1")).toEqual({ allowed: true });
    wrong(guard, "t1", "1.1.1.1", 1);
    advance(60_000);
    const refused = guard.check("t1", "9.9.9.9");
    expect(refused).toEqual({ allowed: false, retryAfterSeconds: 14 * 60 });
    advance(14 * 60_000);
    expect(guard.check("t1", "9.9.9.9")).toEqual({ allowed: true });
  });

  it("F-18 AC-020 refuses an address after 5 wrong tries across links", () => {
    const { guard } = setup();
    for (const token of ["a", "b", "c", "d", "e"])
      wrong(guard, token, "2.2.2.2", 1);
    expect(guard.check("f", "2.2.2.2")).toMatchObject({ allowed: false });
    expect(guard.check("f", "3.3.3.3")).toEqual({ allowed: true });
  });

  it("F-18 AC-021 a correct password clears the link count", () => {
    const { guard } = setup();
    wrong(guard, "t1", undefined, 5);
    expect(guard.check("t1", undefined)).toMatchObject({ allowed: false });
    guard.clearLink("t1");
    expect(guard.check("t1", undefined)).toEqual({ allowed: true });
  });

  it("F-18 AC-021 one link's tries do not count against another link of another address", () => {
    const { guard } = setup();
    wrong(guard, "t1", "1.1.1.1", 5);
    expect(guard.check("t2", "4.4.4.4")).toEqual({ allowed: true });
  });

  it("F-18 AC-022 checking does not extend the window and uses the injected clock", () => {
    const { guard, advance } = setup();
    wrong(guard, "t1", undefined, 5);
    advance(10 * 60_000);
    for (let i = 0; i < 20; i += 1) guard.check("t1", undefined);
    advance(5 * 60_000);
    expect(guard.check("t1", undefined)).toEqual({ allowed: true });
  });

  it("F-18 AC-023 answers an unknown token like a known one", () => {
    const { guard } = setup();
    wrong(guard, "known", undefined, 5);
    wrong(guard, "unknown", undefined, 5);
    expect(guard.check("known", undefined)).toEqual(
      guard.check("unknown", undefined),
    );
  });

  it("F-18 AC-024 holds a bounded number of entries and drops the oldest", () => {
    const { guard } = setup(3);
    wrong(guard, "t1", undefined, 5);
    for (const token of ["t2", "t3", "t4"]) wrong(guard, token, undefined, 1);
    expect(guard.check("t1", undefined)).toEqual({ allowed: true });
    wrong(guard, "t4", undefined, 4);
    expect(guard.check("t4", undefined)).toMatchObject({ allowed: false });
  });

  it("F-18 AC-024 many wrong tries on one link keep the lock time of the newest five", () => {
    const { guard, advance } = setup();
    wrong(guard, "t1", undefined, 3);
    advance(5 * 60_000);
    wrong(guard, "t1", undefined, 20);
    expect(guard.check("t1", undefined)).toEqual({
      allowed: false,
      retryAfterSeconds: 15 * 60,
    });
  });

  it("F-18 AC-024 a new guard starts with empty counters", () => {
    const first = setup();
    wrong(first.guard, "t1", undefined, 5);
    expect(setup().guard.check("t1", undefined)).toEqual({ allowed: true });
  });

  it("F-18 AC-025 without an address only the link limit applies", () => {
    const { guard } = setup();
    wrong(guard, "t1", undefined, 4);
    wrong(guard, "t2", undefined, 4);
    expect(guard.check("t3", undefined)).toEqual({ allowed: true });
    wrong(guard, "t1", undefined, 1);
    expect(guard.check("t1", undefined)).toMatchObject({ allowed: false });
  });

  it("F-18 AC-019 counts the tries left on a link and forgets old ones", () => {
    const { guard, advance } = setup();
    expect(guard.triesLeft("t1")).toBe(5);
    wrong(guard, "t1", undefined, 2);
    expect(guard.triesLeft("t1")).toBe(3);
    advance(16 * 60_000);
    expect(guard.triesLeft("t1")).toBe(5);
  });
});
