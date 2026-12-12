import { describe, expect, it } from "vitest";
import sharp from "sharp";
import type { PhotoDocument } from "@wcs/core";
import {
  createMemoryOriginalStore,
  createMemoryPhotoRepository,
  createMemoryPreviewStore,
  makePhotoPreview,
  MakePreviewError,
  readWatermarkArtwork,
  type PhotoPreviewLog,
  type PreviewStore,
} from "../src/index.js";

const NOW = new Date("2026-12-12T10:00:00.000Z");
const processing: PhotoDocument = {
  id: "p1",
  type: "photo",
  bookingId: "b1",
  fileName: "secret-name.jpg",
  sizeBytes: 100,
  contentType: "image/jpeg",
  state: "processing",
  uploadedAt: "2026-12-12T09:00:00.000Z",
  updatedAt: "2026-12-12T09:00:00.000Z",
  version: 1,
};

async function setup(
  photo: PhotoDocument | null = processing,
  bytes?: Uint8Array,
) {
  const photos = createMemoryPhotoRepository();
  if (photo !== null) await photos.put(photo, null);
  const originals = createMemoryOriginalStore();
  const jpeg =
    bytes ??
    new Uint8Array(
      await sharp({
        create: { width: 300, height: 200, channels: 3, background: "#222" },
      })
        .jpeg()
        .toBuffer(),
    );
  if (bytes !== undefined || photo !== null) originals.put("b1/p1", jpeg);
  const previews = createMemoryPreviewStore();
  const art = await readWatermarkArtwork();
  const logs: PhotoPreviewLog[] = [];
  const deps = {
    photos,
    originals,
    previews,
    artwork: art.ok ? art.value : null,
    now: () => NOW,
    log: (entry: PhotoPreviewLog) => logs.push(entry),
  };
  return { photos, originals, previews, deps, logs };
}

const stored = async (photos: Awaited<ReturnType<typeof setup>>["photos"]) => {
  const found = await photos.get("p1");
  return found.ok ? found.value : null;
};

describe("makePhotoPreview", () => {
  it("F-17 AC-024 writes the preview and marks the photo ready with its size", async () => {
    const { photos, previews, deps } = await setup();
    expect(await makePhotoPreview("b1", "p1", deps, { lastTry: false })).toBe(
      "ready",
    );
    expect(previews.names()).toEqual(["b1/p1.jpg"]);
    const photo = await stored(photos);
    expect(photo?.state).toBe("ready");
    expect(photo?.previewWidth).toBe(300);
    expect(photo?.previewHeight).toBe(200);
    expect(photo?.previewBytes).toBeGreaterThan(0);
  });

  it("F-17 AC-024 processing the same message twice gives one preview and one ready record", async () => {
    const { photos, previews, deps } = await setup();
    await makePhotoPreview("b1", "p1", deps, { lastTry: false });
    expect(await makePhotoPreview("b1", "p1", deps, { lastTry: false })).toBe(
      "skipped",
    );
    expect(previews.names()).toEqual(["b1/p1.jpg"]);
    expect((await stored(photos))?.version).toBe(2);
  });

  it("F-17 AC-023 never changes the original and writes only its own preview name", async () => {
    const { originals, previews, deps } = await setup();
    const before = await originals.read("b1/p1");
    await makePhotoPreview("b1", "p1", deps, { lastTry: false });
    expect(await originals.read("b1/p1")).toEqual(before);
    expect(previews.names()).toEqual(["b1/p1.jpg"]);
  });

  it("F-17 AC-040 ends quietly when the record is gone", async () => {
    const { previews, deps } = await setup(null);
    expect(await makePhotoPreview("b1", "p1", deps, { lastTry: true })).toBe(
      "gone",
    );
    expect(previews.names()).toEqual([]);
  });

  it("F-17 AC-040 ends quietly when the original is gone, without a failed state", async () => {
    const { photos, previews, originals, deps } = await setup();
    await originals.delete("b1/p1");
    expect(await makePhotoPreview("b1", "p1", deps, { lastTry: true })).toBe(
      "gone",
    );
    expect(previews.names()).toEqual([]);
    expect((await stored(photos))?.state).toBe("processing");
  });

  it("F-17 AC-040 leaves no preview when the photo is removed while the preview is drawn", async () => {
    const { photos, previews, deps } = await setup();
    const racing: PreviewStore = {
      ...previews,
      put: async (name, bytes) => {
        const done = await previews.put(name, bytes);
        await photos.delete("p1");
        return done;
      },
    };
    expect(
      await makePhotoPreview(
        "b1",
        "p1",
        { ...deps, previews: racing },
        { lastTry: false },
      ),
    ).toBe("gone");
    expect(previews.names()).toEqual([]);
  });

  it("F-17 AC-040 treats a photo of another booking as gone and writes nothing", async () => {
    const { photos, previews, deps } = await setup();
    expect(await makePhotoPreview("b2", "p1", deps, { lastTry: true })).toBe(
      "gone",
    );
    expect(previews.names()).toEqual([]);
    expect((await stored(photos))?.state).toBe("processing");
  });

  it("F-17 AC-025 a failed try throws for the queue to retry and keeps the photo processing", async () => {
    const { photos, deps } = await setup(processing, new Uint8Array([1, 2, 3]));
    await expect(
      makePhotoPreview("b1", "p1", deps, { lastTry: false }),
    ).rejects.toBeInstanceOf(MakePreviewError);
    expect((await stored(photos))?.state).toBe("processing");
  });

  it("F-17 AC-025 the last failed try marks the photo failed with a reason code", async () => {
    const { photos, deps } = await setup(processing, new Uint8Array([1, 2, 3]));
    await expect(
      makePhotoPreview("b1", "p1", deps, { lastTry: true }),
    ).rejects.toBeInstanceOf(MakePreviewError);
    const photo = await stored(photos);
    expect(photo?.state).toBe("failed");
    expect(photo?.failureReason).toBe("not_an_image");
  });

  it("F-17 AC-025 a missing artwork fails with its own code on the last try", async () => {
    const { photos, deps } = await setup();
    await expect(
      makePhotoPreview(
        "b1",
        "p1",
        { ...deps, artwork: null },
        { lastTry: true },
      ),
    ).rejects.toThrow();
    expect((await stored(photos))?.failureReason).toBe("artwork_missing");
  });

  it("F-17 AC-026 AC-044 logs ids, state and a code only", async () => {
    const { deps, logs } = await setup(processing, new Uint8Array([1]));
    await makePhotoPreview("b1", "p1", deps, { lastTry: true }).catch(
      () => undefined,
    );
    expect(logs.length).toBeGreaterThan(0);
    for (const entry of logs) {
      expect(Object.keys(entry).sort()).toEqual([
        "bookingId",
        "code",
        "photoId",
        "state",
      ]);
    }
    expect(JSON.stringify(logs)).not.toContain("secret-name");
  });
});
