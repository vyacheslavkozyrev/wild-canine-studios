import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  originalBlobName,
  type OrderDocument,
  type PhotoDocument,
} from "@wcs/core";
import {
  buildDeliveryZip,
  BuildZipError,
  createMemoryDeliveryStore,
  createMemoryRepositories,
  deliveryDone,
  deliveryFailed,
  zipBlobName,
  type BuildZipLog,
  type DeliveryStore,
} from "../src/index.js";

const at = "2026-12-14T10:00:00.000Z";
const NOW = new Date("2026-12-20T10:00:00.000Z");
const SENTINEL = "Secret Name Ann Lee.jpg";

const photo = (
  id: string,
  over: Partial<PhotoDocument> = {},
): PhotoDocument => ({
  id,
  type: "photo",
  bookingId: "b1",
  fileName: `${id}.jpg`,
  sizeBytes: 3,
  contentType: "image/jpeg",
  state: "ready",
  uploadedAt: at,
  updatedAt: at,
  version: 1,
  ...over,
});

const order = (over: Partial<OrderDocument> = {}): OrderDocument =>
  ({
    id: "order-b1",
    type: "order",
    bookingId: "b1",
    galleryId: "gallery-b1",
    chosenPhotoIds: ["p1", "p2"],
    status: "paid",
    paidAt: at,
    delivery: { zipState: "preparing" },
    history: [],
    createdAt: at,
    updatedAt: at,
    version: 3,
    ...over,
  }) as unknown as OrderDocument;

async function setup(
  photos: PhotoDocument[],
  doc: OrderDocument = order(),
  bytes: Record<string, Uint8Array> = {},
) {
  const repositories = createMemoryRepositories();
  const store = createMemoryDeliveryStore();
  await repositories.orders.put(doc, null);
  for (const p of photos) {
    await repositories.photos.put(p, null);
    store.putOriginal(
      originalBlobName("b1", p.id),
      bytes[p.id] ?? Uint8Array.from([1, 2, 3]),
    );
  }
  const logs: BuildZipLog[] = [];
  const deps = {
    repositories,
    store: store as DeliveryStore,
    now: () => NOW,
    log: (entry: BuildZipLog) => logs.push(entry),
  };
  return { repositories, store, deps, logs };
}

const files = (zip: Uint8Array | undefined) =>
  Object.keys(unzipSync(zip ?? new Uint8Array(0))).sort();

describe("F-20 buildDeliveryZip", () => {
  it("F-20 AC-014 zips the delivered photos under cleaned, unique names and sets ready", async () => {
    const { repositories, store, deps } = await setup([
      photo("p1", { fileName: "../a/Dog.jpg" }),
      photo("p2", { fileName: "dog.JPG" }),
    ]);
    expect(await buildDeliveryZip("b1", deps, { lastTry: false })).toBe(
      "ready",
    );
    const zip = store.zip(zipBlobName("b1"));
    expect(files(zip)).toEqual(["Dog.jpg", "dog-2.JPG"]);
    expect([...(unzipSync(zip ?? new Uint8Array())["Dog.jpg"] ?? [])]).toEqual([
      1, 2, 3,
    ]);
    const stored = await repositories.orders.getByBooking("b1");
    const saved = stored.ok ? stored.value : null;
    expect(saved?.delivery?.zipState).toBe("ready");
    expect(saved?.delivery?.zipReadyAt).toBe(NOW.toISOString());
    expect(saved?.delivery?.zipSizeBytes).toBe(zip?.byteLength);
    expect(saved?.version).toBe(4);
  });

  it("F-20 AC-015 adds only chosen photos that are ready", async () => {
    const { store, deps } = await setup(
      [
        photo("p1"),
        photo("p2", { state: "processing" }),
        photo("p3"),
        photo("p4", { state: "failed" }),
      ],
      order({ chosenPhotoIds: ["p1", "p2", "p4", "gone"] }),
    );
    await buildDeliveryZip("b1", deps, { lastTry: false });
    expect(files(store.zip(zipBlobName("b1")))).toEqual(["p1.jpg"]);
  });

  it("F-20 AC-015 an unpaid order gets no zip", async () => {
    const { store, deps } = await setup(
      [photo("p1")],
      order({ status: "awaiting_payment" } as Partial<OrderDocument>),
    );
    expect(await buildDeliveryZip("b1", deps, { lastTry: false })).toBe(
      "skipped",
    );
    expect(store.zipNames()).toEqual([]);
  });

  it("F-20 AC-016 streams in pieces and stores without recompression", async () => {
    const big = new Uint8Array(2_000_000).map((_, i) => (i * 7919) % 251);
    const { store, deps } = await setup([photo("p1"), photo("p2")], order(), {
      p1: big,
      p2: big,
    });
    const limit = 100_000;
    let read = 0;
    let written = 0;
    let largestLag = 0;
    let largestPiece = 0;
    const streaming: DeliveryStore = {
      ...store,
      openOriginalStream: async (name) => {
        const opened = await store.openOriginalStream(name);
        if (!opened.ok) return opened;
        const source = opened.value;
        return deliveryDone(
          (async function* () {
            for await (const whole of source) {
              for (let at = 0; at < whole.byteLength; at += 50_000) {
                const piece = whole.subarray(at, at + 50_000);
                read += piece.byteLength;
                yield piece;
              }
            }
          })(),
        );
      },
      writeZip: async (name, source) => {
        const pieces: Uint8Array[] = [];
        for await (const piece of source) {
          written += piece.byteLength;
          largestPiece = Math.max(largestPiece, piece.byteLength);
          largestLag = Math.max(largestLag, read - written);
          pieces.push(piece);
        }
        const all = new Uint8Array(written);
        let offset = 0;
        for (const piece of pieces) {
          all.set(piece, offset);
          offset += piece.byteLength;
        }
        return store.writeZip(
          name,
          (async function* () {
            yield all;
          })(),
        );
      },
    };
    expect(
      await buildDeliveryZip(
        "b1",
        { ...deps, store: streaming },
        { lastTry: false },
      ),
    ).toBe("ready");
    expect(largestPiece).toBeLessThanOrEqual(limit);
    expect(largestLag).toBeLessThanOrEqual(limit);
    const zip = store.zip(zipBlobName("b1")) ?? new Uint8Array();
    // Store-only: the zip is the data plus a small header per entry.
    expect(zip.byteLength).toBeGreaterThanOrEqual(4_000_000);
    expect(zip.byteLength).toBeLessThan(4_000_000 + 1_000);
    expect(unzipSync(zip)["p2.jpg"]?.byteLength).toBe(2_000_000);
  });

  it("F-20 AC-017 a zip already ready is left alone", async () => {
    const { repositories, store, deps } = await setup(
      [photo("p1")],
      order({ delivery: { zipState: "ready", zipReadyAt: at } }),
    );
    expect(await buildDeliveryZip("b1", deps, { lastTry: false })).toBe(
      "skipped",
    );
    expect(store.zipNames()).toEqual([]);
    const stored = await repositories.orders.getByBooking("b1");
    expect(stored.ok && stored.value?.version).toBe(3);
  });

  it("F-20 AC-017 a rerun after a crash replaces the unfinished blob", async () => {
    const { store, deps } = await setup([photo("p1")]);
    store.putUnfinishedZip(zipBlobName("b1"), Uint8Array.from([9, 9]));
    await buildDeliveryZip("b1", deps, { lastTry: false });
    expect(store.zipNames()).toEqual([zipBlobName("b1")]);
    expect(files(store.zip(zipBlobName("b1")))).toEqual(["p1.jpg"]);
  });

  it("F-20 AC-017 a stream that breaks leaves no zip and the order preparing", async () => {
    const { repositories, store, deps } = await setup([photo("p1")]);
    const broken: DeliveryStore = {
      ...store,
      openOriginalStream: async () =>
        deliveryDone(
          (async function* () {
            yield Uint8Array.from([1]);
            throw new Error(SENTINEL);
          })(),
        ),
    };
    await expect(
      buildDeliveryZip("b1", { ...deps, store: broken }, { lastTry: false }),
    ).rejects.toMatchObject({ code: "storage_error" });
    expect(store.zipNames()).toEqual([]);
    const stored = await repositories.orders.getByBooking("b1");
    expect(stored.ok && stored.value?.delivery?.zipState).toBe("preparing");
  });

  it.each([
    ["not_found", "original_missing"],
    ["unavailable", "storage_error"],
  ] as const)(
    "F-20 AC-018 a %s original fails with %s on the last try only",
    async (error, code) => {
      const { repositories, store, deps } = await setup([photo("p1")]);
      const failing: DeliveryStore = {
        ...store,
        openOriginalStream: async () => deliveryFailed(error),
      };
      const run = (lastTry: boolean) =>
        buildDeliveryZip("b1", { ...deps, store: failing }, { lastTry });
      await expect(run(false)).rejects.toBeInstanceOf(BuildZipError);
      let stored = await repositories.orders.getByBooking("b1");
      expect(stored.ok && stored.value?.delivery?.zipState).toBe("preparing");
      await expect(run(true)).rejects.toMatchObject({ code });
      stored = await repositories.orders.getByBooking("b1");
      expect(stored.ok && stored.value?.delivery?.zipState).toBe("failed");
      expect(stored.ok && stored.value?.delivery?.zipReason).toBe(code);
    },
  );

  it("F-20 AC-018 a store that cannot write fails with storage_error", async () => {
    const { store, deps } = await setup([photo("p1")]);
    const failing: DeliveryStore = {
      ...store,
      writeZip: async () => deliveryFailed("unavailable"),
    };
    await expect(
      buildDeliveryZip("b1", { ...deps, store: failing }, { lastTry: false }),
    ).rejects.toMatchObject({ code: "storage_error" });
  });

  it("F-20 AC-035 no log line, error or stored reason holds a file name", async () => {
    const { repositories, store, deps, logs } = await setup([
      photo("p1", { fileName: SENTINEL }),
    ]);
    const failing: DeliveryStore = {
      ...store,
      openOriginalStream: async () =>
        deliveryDone(
          (async function* () {
            yield Uint8Array.from([1]);
            throw new Error(SENTINEL);
          })(),
        ),
    };
    const error = await buildDeliveryZip(
      "b1",
      { ...deps, store: failing },
      { lastTry: true },
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BuildZipError);
    const stored = await repositories.orders.getByBooking("b1");
    const text = JSON.stringify([
      logs,
      String(error),
      stored.ok ? stored.value?.delivery : null,
      stored.ok ? stored.value?.history : null,
    ]);
    expect(text).not.toContain("Secret");
    expect(text).not.toContain("Ann");
    expect(text).not.toContain(".jpg");
    expect(text).not.toContain("memory://");
  });
});
