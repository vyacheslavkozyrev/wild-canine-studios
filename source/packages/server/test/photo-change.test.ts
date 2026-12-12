import { describe, expect, it } from "vitest";
import type { BookingDocument, PhotoDocument } from "@wcs/core";
import {
  createInMemoryPreviewQueue,
  createMemoryOriginalStore,
  createMemoryPreviewStore,
  createMemoryRepositories,
  originalFailed,
  removePhoto,
  retryPhotoPreview,
  type PhotoChangeContext,
} from "../src/index.js";

const NOW = new Date("2026-12-12T10:00:00.000Z");
const at = NOW.toISOString();

const booking = (status: BookingDocument["status"]): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    status,
    preferredTimes: [],
    reschedules: [],
    createdAt: at,
    updatedAt: at,
  }) as unknown as BookingDocument;

const photo = (over: Partial<PhotoDocument> = {}): PhotoDocument => ({
  id: "p1",
  type: "photo",
  bookingId: "b1",
  fileName: "dog.jpg",
  sizeBytes: 3,
  contentType: "image/jpeg",
  state: "ready",
  uploadedAt: at,
  updatedAt: at,
  version: 1,
  ...over,
});

async function setup(
  status: BookingDocument["status"] = "in_editing",
  stored: PhotoDocument = photo(),
) {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(booking(status));
  await repositories.photos.put(stored, null);
  const originals = createMemoryOriginalStore();
  const previews = createMemoryPreviewStore();
  originals.put("b1/p1", new Uint8Array([1, 2, 3]));
  await previews.put("b1/p1.jpg", new Uint8Array([9]));
  const queue = createInMemoryPreviewQueue();
  const context: PhotoChangeContext = {
    repositories,
    originals,
    previews,
    queue,
    now: NOW,
  };
  return { repositories, originals, previews, queue, context };
}

const stored = async (s: Awaited<ReturnType<typeof setup>>) => {
  const found = await s.repositories.photos.get("p1");
  return found.ok ? found.value : undefined;
};

describe("retryPhotoPreview", () => {
  it("F-17 AC-033 queues a failed preview again and clears the reason", async () => {
    const s = await setup(
      "in_editing",
      photo({ state: "failed", failureReason: "preview_failed" }),
    );
    expect(await retryPhotoPreview("p1", s.context)).toEqual({ ok: true });
    expect(await stored(s)).toMatchObject({ state: "processing", version: 2 });
    expect((await stored(s))?.failureReason).toBeUndefined();
    expect(s.queue.messages).toHaveLength(1);
  });

  it.each([
    [
      "a file that is no image",
      { state: "failed", failureReason: "not_an_image" },
    ],
    ["a ready photo", { state: "ready" }],
    ["a processing photo", { state: "processing" }],
  ] as const)("F-17 AC-033 refuses a retry for %s", async (_name, over) => {
    const s = await setup("in_editing", photo(over));
    expect(await retryPhotoPreview("p1", s.context)).toEqual({
      ok: false,
      error: "retry_not_allowed",
    });
    expect(s.queue.messages).toHaveLength(0);
  });

  it("F-17 AC-033 answers not_found for an unknown photo", async () => {
    const s = await setup();
    expect(await retryPhotoPreview("nope", s.context)).toEqual({
      ok: false,
      error: "not_found",
    });
  });

  it("F-17 AC-033 puts the photo back to failed when the queue is down", async () => {
    const s = await setup(
      "in_editing",
      photo({ state: "failed", failureReason: "preview_failed" }),
    );
    s.queue.failWith = "unavailable";
    expect(await retryPhotoPreview("p1", s.context)).toEqual({
      ok: false,
      error: "unavailable",
    });
    expect(await stored(s)).toMatchObject({
      state: "failed",
      failureReason: "preview_failed",
    });
  });
});

describe("removePhoto", () => {
  it("F-17 AC-038 AC-043 deletes the original, the preview and the record of that photo only", async () => {
    const s = await setup();
    await s.repositories.photos.put(photo({ id: "p2" }), null);
    expect(await removePhoto("p1", s.context)).toEqual({ ok: true });
    expect(await stored(s)).toBeNull();
    expect((await s.originals.stat("b1/p1")).ok).toBe(false);
    expect(s.previews.names()).toEqual([]);
    const other = await s.repositories.photos.get("p2");
    expect(other.ok && other.value).not.toBeNull();
  });

  it("F-17 AC-038 a blob that does not exist is not an error", async () => {
    const s = await setup(
      "confirmed",
      photo({ state: "failed", failureReason: "original_missing" }),
    );
    await s.originals.delete("b1/p1");
    await s.previews.delete("b1/p1.jpg");
    expect(await removePhoto("p1", s.context)).toEqual({ ok: true });
    expect(await stored(s)).toBeNull();
  });

  it("F-17 AC-039 keeps the record when a blob cannot be deleted, and a retry works", async () => {
    const s = await setup();
    const failing = {
      ...s.context,
      originals: { delete: async () => originalFailed("unavailable") },
    };
    expect(await removePhoto("p1", failing)).toEqual({
      ok: false,
      error: "unavailable",
    });
    expect(await stored(s)).not.toBeNull();
    expect(await removePhoto("p1", s.context)).toEqual({ ok: true });
  });

  it("F-17 AC-039 keeps the record when the preview cannot be deleted", async () => {
    const s = await setup();
    const failing = {
      ...s.context,
      previews: { delete: async () => originalFailed("unavailable") },
    };
    expect((await removePhoto("p1", failing)).ok).toBe(false);
    expect(await stored(s)).not.toBeNull();
  });

  it("F-17 AC-040 removes a processing photo", async () => {
    const s = await setup("in_editing", photo({ state: "processing" }));
    expect(await removePhoto("p1", s.context)).toEqual({ ok: true });
    expect(await stored(s)).toBeNull();
  });

  it.each(["gallery_open", "delivered"] as const)(
    "F-17 AC-041 refuses removal when the booking is %s and changes nothing",
    async (status) => {
      const s = await setup(status as BookingDocument["status"]);
      expect(await removePhoto("p1", s.context)).toEqual({
        ok: false,
        error: "gallery_published",
      });
      expect(await stored(s)).not.toBeNull();
      expect((await s.originals.stat("b1/p1")).ok).toBe(true);
      expect(s.previews.names()).toEqual(["b1/p1.jpg"]);
    },
  );

  it("F-17 AC-044 no error carries the file name", async () => {
    const s = await setup("delivered");
    expect(JSON.stringify(await removePhoto("p1", s.context))).not.toContain(
      "dog.jpg",
    );
  });
});
