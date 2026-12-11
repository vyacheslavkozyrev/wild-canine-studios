import { describe, expect, it, vi } from "vitest";
import { DeliverCopyError, releaseCopyMessage } from "@wcs/server";
import { handleReleaseCopyMessage } from "../src/release-copy";

vi.mock("@azure/functions", () => ({
  app: { setup: vi.fn(), storageQueue: vi.fn() },
}));

function setup(deliver: (id: string) => Promise<unknown> = async () => "sent") {
  const delivered: string[] = [];
  const lines: string[] = [];
  return {
    delivered,
    lines,
    deps: {
      deliver: async (id: string) => {
        delivered.push(id);
        return deliver(id);
      },
      log: (line: string) => lines.push(line),
    },
  };
}

describe("F-15 release-copy queue trigger", () => {
  it("F-15 AC-024 delivers the release named by a text message", async () => {
    const { deps, delivered } = setup();
    await expect(
      handleReleaseCopyMessage(releaseCopyMessage("rel-1"), deps),
    ).resolves.toBe("delivered");
    expect(delivered).toEqual(["rel-1"]);
  });

  it("F-15 AC-024 delivers when the host hands the JSON over as an object", async () => {
    const { deps, delivered } = setup();
    await handleReleaseCopyMessage({ releaseId: "rel-2" }, deps);
    expect(delivered).toEqual(["rel-2"]);
  });

  it("F-15 AC-026 a failed delivery rethrows so the host retries, logging the step only", async () => {
    const { deps, lines } = setup(async () => {
      throw new DeliverCopyError("send");
    });
    await expect(
      handleReleaseCopyMessage(releaseCopyMessage("rel-3"), deps),
    ).rejects.toBeInstanceOf(DeliverCopyError);
    expect(lines).toEqual(["release-copy: delivery failed at send"]);
  });

  it("F-15 AC-027 a retried message delivers on the second attempt", async () => {
    let calls = 0;
    const { deps, delivered } = setup(async () => {
      calls += 1;
      if (calls === 1) throw new DeliverCopyError("store");
      return "sent";
    });
    const text = releaseCopyMessage("rel-4");
    await expect(handleReleaseCopyMessage(text, deps)).rejects.toThrow();
    await expect(handleReleaseCopyMessage(text, deps)).resolves.toBe(
      "delivered",
    );
    expect(delivered).toEqual(["rel-4", "rel-4"]);
  });

  it.each([
    ["not JSON", "jane@example.com secret"],
    ["no id", { other: "jane@example.com" }],
    ["extra key", { releaseId: "r", email: "jane@example.com" }],
    ["empty id", { releaseId: "" }],
    ["a number", 42],
  ])(
    "F-15 AC-041 drops a bad message (%s) without delivering or logging it",
    async (_name, message) => {
      const { deps, delivered, lines } = setup();
      await expect(handleReleaseCopyMessage(message, deps)).resolves.toBe(
        "dropped",
      );
      expect(delivered).toEqual([]);
      expect(lines.join("\n")).not.toContain("jane@example.com");
      expect(lines).toEqual([
        "release-copy: message dropped, not a release id",
      ]);
    },
  );

  it("F-15 AC-026 a failure of another kind is logged as unknown and rethrown", async () => {
    const { deps, lines } = setup(async () => {
      throw new Error("jane@example.com");
    });
    await expect(
      handleReleaseCopyMessage(releaseCopyMessage("r"), deps),
    ).rejects.toThrow();
    expect(lines).toEqual(["release-copy: delivery failed at unknown"]);
  });
});

describe("F-15 release-copy host settings", () => {
  it("F-15 AC-026 host.json bounds the retries so the poison queue takes the message", async () => {
    const { readFileSync } = await import("node:fs");
    const host = JSON.parse(
      readFileSync(new URL("../host.json", import.meta.url), "utf8"),
    ) as { extensions?: { queues?: { maxDequeueCount?: number } } };
    expect(host.extensions?.queues?.maxDequeueCount).toBeGreaterThan(1);
  });
});
