import { describe, expect, it, vi } from "vitest";
import { deliveryZipMessage } from "@wcs/server";
import {
  DELIVERY_ZIP_MAX_TRIES,
  handleDeliveryZipMessage,
} from "../src/delivery-zip";

vi.mock("@azure/functions", () => ({
  app: { setup: vi.fn(), storageQueue: vi.fn() },
}));

function setup(build: () => Promise<unknown> = async () => "ready") {
  const calls: { bookingId: string; lastTry: boolean }[] = [];
  const lines: string[] = [];
  return {
    calls,
    lines,
    deps: {
      build: async (bookingId: string, options: { lastTry: boolean }) => {
        calls.push({ bookingId, lastTry: options.lastTry });
        return build();
      },
      log: (line: string) => lines.push(line),
    },
  };
}

describe("F-20 delivery-zip queue trigger", () => {
  it("F-20 AC-018 builds the zip of the booking named by a text message", async () => {
    const { deps, calls } = setup();
    await expect(
      handleDeliveryZipMessage(deliveryZipMessage("b-1"), 1, deps),
    ).resolves.toBe("done");
    expect(calls).toEqual([{ bookingId: "b-1", lastTry: false }]);
  });

  it("F-20 AC-018 accepts the JSON object the host hands over", async () => {
    const { deps, calls } = setup();
    await handleDeliveryZipMessage({ bookingId: "b-2" }, 1, deps);
    expect(calls[0]?.bookingId).toBe("b-2");
  });

  it("F-20 AC-045 the last try is the third delivery, the host's limit", () => {
    expect(DELIVERY_ZIP_MAX_TRIES).toBe(3);
  });

  it.each([
    [1, false],
    [2, false],
    [3, true],
    [4, true],
  ])("F-20 AC-045 delivery %i is the last try: %s", async (count, lastTry) => {
    const { deps, calls } = setup();
    await handleDeliveryZipMessage(deliveryZipMessage("b"), count, deps);
    expect(calls[0]?.lastTry).toBe(lastTry);
  });

  it("F-20 AC-045 a failure rethrows so the host redelivers", async () => {
    const { deps } = setup(async () => {
      throw new Error("boom");
    });
    await expect(
      handleDeliveryZipMessage(deliveryZipMessage("b"), 1, deps),
    ).rejects.toThrow("boom");
  });

  it.each([
    "not json",
    "{}",
    '{"bookingId":""}',
    "[]",
    "null",
    '{"bookingId":"b","x":1}',
  ])(
    "F-20 AC-035 drops a message that is not a booking id (%s) and logs no content",
    async (text) => {
      const { deps, calls, lines } = setup();
      await expect(handleDeliveryZipMessage(text, 1, deps)).resolves.toBe(
        "dropped",
      );
      expect(calls).toEqual([]);
      expect(lines).toEqual([
        "delivery-zip: message dropped, not a booking id",
      ]);
    },
  );
});
