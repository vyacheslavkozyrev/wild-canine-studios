import { describe, expect, it, vi } from "vitest";
import type { ExpireDepositsResult } from "@wcs/server";
import {
  EXPIRE_DEPOSITS_SCHEDULE,
  handleExpireDeposits,
} from "../src/expire-deposits";

vi.mock("@azure/functions", () => ({
  app: { setup: vi.fn(), storageQueue: vi.fn(), timer: vi.fn() },
}));

const clean: ExpireDepositsResult = {
  expired: 2,
  skipped: 1,
  failed: 0,
  slotNotFreed: 0,
  slotFreedLater: 0,
  slotNotFreedIds: [],
  failedIds: [],
  slotFreedLaterIds: [],
  listed: true,
};

function run(result: ExpireDepositsResult) {
  const lines: string[] = [];
  const promise = handleExpireDeposits({
    expire: async () => result,
    log: (line) => lines.push(line),
  });
  return { lines, promise };
}

describe("F-16 expire-deposits timer", () => {
  it("F-16 AC-026 runs once an hour, on the hour", () => {
    expect(EXPIRE_DEPOSITS_SCHEDULE).toBe("0 0 * * * *");
  });

  it("F-16 AC-026 logs the counts and returns the result", async () => {
    const { lines, promise } = run(clean);
    await expect(promise).resolves.toBe(clean);
    expect(lines).toEqual([
      "expire-deposits: finished, expired=2 skipped=1 failed=0 slotNotFreed=0 slotFreedLater=0",
    ]);
  });

  it("F-16 AC-029 makes a failed booking visible without throwing", async () => {
    const result = {
      ...clean,
      failed: 1,
      failedIds: ["b-9"],
      slotNotFreed: 1,
      slotNotFreedIds: ["b-8"],
    };
    const { lines, promise } = run(result);
    await expect(promise).resolves.toBe(result);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("finished with failures");
    expect(lines[0]).toContain("failedIds=b-9");
    expect(lines[0]).toContain("slotNotFreedIds=b-8");
  });

  it("F-16 AC-029 makes an unlisted run visible", async () => {
    const { lines, promise } = run({ ...clean, expired: 0, listed: false });
    await expect(promise).resolves.toMatchObject({ listed: false });
    expect(lines[0]).toContain("could not be listed");
  });
});
