import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { PHOTO_PREVIEW_QUEUE_NAME, previewMessage } from "@wcs/server";
import {
  PHOTO_PREVIEW_MAX_TRIES,
  dequeueCountOf,
  handlePhotoPreviewMessage,
} from "../src/photo-preview";

vi.mock("@azure/functions", () => ({
  app: { setup: vi.fn(), storageQueue: vi.fn() },
}));

function setup(make: () => Promise<unknown> = async () => "ready") {
  const calls: { bookingId: string; photoId: string; lastTry: boolean }[] = [];
  const lines: string[] = [];
  return {
    calls,
    lines,
    deps: {
      make: async (
        bookingId: string,
        photoId: string,
        options: { lastTry: boolean },
      ) => {
        calls.push({ bookingId, photoId, lastTry: options.lastTry });
        return make();
      },
      log: (line: string) => lines.push(line),
    },
  };
}

describe("F-17 photo-preview queue trigger", () => {
  it("F-17 AC-023 makes the preview of the photo named by a text message", async () => {
    const { deps, calls } = setup();
    await expect(
      handlePhotoPreviewMessage(previewMessage("b-1", "p-1"), 1, deps),
    ).resolves.toBe("done");
    expect(calls).toEqual([
      { bookingId: "b-1", photoId: "p-1", lastTry: false },
    ]);
  });

  it("F-17 AC-023 accepts the JSON object the host hands over", async () => {
    const { deps, calls } = setup();
    await handlePhotoPreviewMessage(
      { bookingId: "b-2", photoId: "p-2" },
      1,
      deps,
    );
    expect(calls[0]).toMatchObject({ bookingId: "b-2", photoId: "p-2" });
  });

  it.each([
    [1, false],
    [2, false],
    [3, true],
    [4, true],
  ])("F-17 AC-025 delivery %i is the last try: %s", async (count, lastTry) => {
    const { deps, calls } = setup();
    await handlePhotoPreviewMessage(previewMessage("b", "p"), count, deps);
    expect(calls[0]?.lastTry).toBe(lastTry);
  });

  it("F-17 AC-025 a failure rethrows so the host redelivers", async () => {
    const { deps } = setup(async () => {
      throw new Error("boom");
    });
    await expect(
      handlePhotoPreviewMessage(previewMessage("b", "p"), 1, deps),
    ).rejects.toThrow("boom");
  });

  it.each(["not json", "{}", '{"bookingId":"b"}', "[]", "null"])(
    "F-17 AC-025 drops a message that is not two ids (%s) without making a preview",
    async (text) => {
      const { deps, calls, lines } = setup();
      await expect(handlePhotoPreviewMessage(text, 1, deps)).resolves.toBe(
        "dropped",
      );
      expect(calls).toEqual([]);
      expect(lines).toEqual([
        "photo-preview: message dropped, not a booking and photo id",
      ]);
    },
  );

  it.each([
    [{ dequeueCount: 2 }, 2],
    [{ dequeueCount: "3" }, 3],
    [{ dequeueCount: 0 }, 1],
    [{}, 1],
    [undefined, 1],
  ])("F-17 AC-025 reads the delivery number from %j", (metadata, count) => {
    expect(dequeueCountOf(metadata)).toBe(count);
  });
});

describe("F-17 photo-preview host settings", () => {
  it("F-17 AC-025 host.json allows exactly the tries of the last-try rule, so the poison queue takes the message", () => {
    const host = JSON.parse(
      readFileSync(new URL("../host.json", import.meta.url), "utf8"),
    ) as { extensions?: { queues?: { maxDequeueCount?: number } } };
    expect(host.extensions?.queues?.maxDequeueCount).toBe(
      PHOTO_PREVIEW_MAX_TRIES,
    );
    expect(PHOTO_PREVIEW_QUEUE_NAME).toBe("photo-previews");
  });
});
