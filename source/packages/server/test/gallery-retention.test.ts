import { describe, expect, it } from "vitest";
import type {
  BookingDocument,
  GalleryDocument,
  OrderDocument,
  PhotoDocument,
} from "@wcs/core";
import {
  createBookingStorageDeleter,
  createMemoryDeliveryStore,
  createMemoryPhotoBlobs,
  createMemoryRepositories,
  deleteExpiredGalleries,
  zipBlobName,
  type DeleteExpiredLogEntry,
  type Repositories,
} from "../src/index.js";

const NOW = new Date("2027-12-20T10:00:00.000Z");
const at = "2026-12-14T10:00:00.000Z";
const PAST = "2027-12-19T10:00:00.000Z";
const FUTURE = "2028-02-12T05:59:59.000Z";

const booking = (id: string, status: BookingDocument["status"]) =>
  ({
    id,
    type: "booking",
    status,
    language: "en",
    client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
    pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
    preferredTimes: [],
    reschedules: [],
    createdAt: at,
    updatedAt: at,
  }) as unknown as BookingDocument;

const gallery = (
  id: string,
  over: Partial<GalleryDocument> = {},
): GalleryDocument => ({
  id: `gallery-${id}`,
  type: "gallery",
  bookingId: id,
  linkTokenHash: `hash-${id}`,
  passwordHash: "x",
  passwordVersion: 1,
  publishedAt: at,
  closesAt: "2027-03-01T05:59:59.000Z",
  deleteAfter: PAST,
  email: { state: "sent", sentAt: at },
  history: [{ kind: "published", by: "admin", at }],
  updatedAt: at,
  version: 1,
  ...over,
});

const photo = (id: string, bookingId: string): PhotoDocument => ({
  id,
  type: "photo",
  bookingId,
  fileName: `${id}.jpg`,
  sizeBytes: 3,
  contentType: "image/jpeg",
  state: "ready",
  uploadedAt: at,
  updatedAt: at,
  version: 1,
});

const order = (bookingId: string): OrderDocument =>
  ({
    id: `order-${bookingId}`,
    type: "order",
    bookingId,
    galleryId: `gallery-${bookingId}`,
    chosenPhotoIds: [],
    status: "paid",
    delivery: {
      zipState: "ready",
      zipReadyAt: at,
      zipSizeBytes: 10,
      emailState: "sent",
    },
    history: [],
    createdAt: at,
    updatedAt: at,
    version: 1,
  }) as unknown as OrderDocument;

async function setup(
  entries: {
    id: string;
    status?: BookingDocument["status"];
    gallery?: Partial<GalleryDocument>;
  }[],
) {
  const repositories = createMemoryRepositories();
  const blobs = createMemoryPhotoBlobs();
  const deliveries = createMemoryDeliveryStore();
  for (const e of entries) {
    await repositories.bookings.put(booking(e.id, e.status ?? "closed"));
    await repositories.galleries.put(gallery(e.id, e.gallery), null);
    await repositories.photos.put(photo(`${e.id}-p1`, e.id), null);
    await repositories.photos.put(photo(`${e.id}-p2`, e.id), null);
    await repositories.orders.put(order(e.id), null);
    blobs.put("originals", `${e.id}/${e.id}-p1.jpg`);
    blobs.put("previews", `${e.id}/${e.id}-p1.jpg`);
    deliveries.putUnfinishedZip(zipBlobName(e.id), new Uint8Array([1]));
  }
  const storage = createBookingStorageDeleter(blobs, deliveries);
  return { repositories, blobs, deliveries, storage };
}

const statusOf = async (r: Repositories, id: string) => {
  const found = await r.bookings.get(id);
  return found.ok ? found.value?.status : undefined;
};
const galleryOf = async (r: Repositories, id: string) => {
  const found = await r.galleries.getByBooking(id);
  return found.ok ? found.value : null;
};
const photoOf = async (r: Repositories, id: string) => {
  const found = await r.photos.get(id);
  return found.ok ? found.value : null;
};

describe("deleteExpiredGalleries", () => {
  it("F-21 AC-031 AC-032 deletes the files, marks photos, clears the zip, expires the booking and keeps the records", async () => {
    const { repositories: r, blobs, storage } = await setup([{ id: "b1" }]);
    const result = await deleteExpiredGalleries({
      repositories: r,
      storage,
      now: NOW,
    });
    expect(result).toMatchObject({ deleted: 1, skipped: 0, failed: 0 });
    expect(blobs.names("originals")).toEqual([]);
    expect(blobs.names("previews")).toEqual([]);
    expect(await statusOf(r, "b1")).toBe("expired");
    expect((await photoOf(r, "b1-p1"))?.deletedAt).toBe(NOW.toISOString());
    expect((await photoOf(r, "b1-p2"))?.deletedAt).toBe(NOW.toISOString());
    const stored = await galleryOf(r, "b1");
    expect(stored?.photosDeletedAt).toBe(NOW.toISOString());
    expect(stored?.history.at(-1)).toEqual({
      kind: "photos_deleted",
      by: "system",
      at: NOW.toISOString(),
    });
    const o = await r.orders.getByBooking("b1");
    expect(o.ok && o.value?.delivery).toEqual({
      zipState: "none",
      emailState: "sent",
      emailReason: undefined,
      emailSentAt: undefined,
    });
    expect(o.ok && o.value?.status).toBe("paid");
  });

  it("F-21 AC-030 deletes nothing before deleteAfter and closes then deletes an open gallery past it", async () => {
    const {
      repositories: r,
      storage,
      blobs,
    } = await setup([
      { id: "early", gallery: { deleteAfter: FUTURE } },
      { id: "open", status: "gallery_open" },
    ]);
    const result = await deleteExpiredGalleries({
      repositories: r,
      storage,
      now: NOW,
    });
    expect(result.deleted).toBe(1);
    expect(await statusOf(r, "early")).toBe("closed");
    expect(await statusOf(r, "open")).toBe("expired");
    expect(blobs.names("originals")).toEqual(["early/early-p1.jpg"]);
  });

  it("F-21 AC-033 a second run changes nothing and a missing blob counts as deleted", async () => {
    const { repositories: r, storage } = await setup([{ id: "b1" }]);
    await deleteExpiredGalleries({ repositories: r, storage, now: NOW });
    const before = await galleryOf(r, "b1");
    const again = await deleteExpiredGalleries({
      repositories: r,
      storage,
      now: new Date("2027-12-21T10:00:00.000Z"),
    });
    expect(again).toMatchObject({ deleted: 0, skipped: 0, failed: 0 });
    expect(await galleryOf(r, "b1")).toEqual(before);
  });

  it("F-21 AC-034 a storage error leaves the gallery retryable and the others go on", async () => {
    const {
      repositories: r,
      storage,
      blobs,
    } = await setup([{ id: "b1" }, { id: "b2" }]);
    const failing = {
      ...storage,
      deleteBooking: async (id: string) =>
        id === "b1"
          ? ({ ok: false, error: "unavailable" } as const)
          : storage.deleteBooking(id),
    };
    const result = await deleteExpiredGalleries({
      repositories: r,
      storage: failing,
      now: NOW,
    });
    expect(result).toMatchObject({ deleted: 1, failed: 1, failedIds: ["b1"] });
    expect(await statusOf(r, "b1")).toBe("closed");
    expect((await photoOf(r, "b1-p1"))?.deletedAt).toBeUndefined();
    expect((await galleryOf(r, "b1"))?.photosDeletedAt).toBeUndefined();
    expect(await statusOf(r, "b2")).toBe("expired");
    blobs.failWith(undefined);
    const retry = await deleteExpiredGalleries({
      repositories: r,
      storage,
      now: NOW,
    });
    expect(retry.deleted).toBe(1);
    expect(await statusOf(r, "b1")).toBe("expired");
  });

  it("F-21 AC-034 a storage outage thrown by the blobs is counted, not raised", async () => {
    const { repositories: r, storage, blobs } = await setup([{ id: "b1" }]);
    blobs.failWith(new Error("https://secret.example/b1/x.jpg"));
    const result = await deleteExpiredGalleries({
      repositories: r,
      storage,
      now: NOW,
    });
    expect(result).toMatchObject({ deleted: 0, failed: 1 });
    expect(await statusOf(r, "b1")).toBe("closed");
  });

  it("F-21 AC-034 finishes a gallery stamped but not yet expired", async () => {
    const { repositories: r, storage } = await setup([
      { id: "b1", gallery: { photosDeletedAt: PAST } },
    ]);
    const result = await deleteExpiredGalleries({
      repositories: r,
      storage,
      now: NOW,
    });
    expect(result.deleted).toBe(1);
    expect(await statusOf(r, "b1")).toBe("expired");
    expect((await galleryOf(r, "b1"))?.version).toBe(1);
  });

  it("F-21 AC-036 deletes only the selected booking's blobs", async () => {
    const {
      repositories: r,
      storage,
      blobs,
      deliveries,
    } = await setup([
      { id: "b1" },
      { id: "b10", gallery: { deleteAfter: FUTURE } },
    ]);
    await deleteExpiredGalleries({ repositories: r, storage, now: NOW });
    expect(blobs.names("originals")).toEqual(["b10/b10-p1.jpg"]);
    expect(blobs.names("previews")).toEqual(["b10/b10-p1.jpg"]);
    expect(deliveries.zipNames().length).toBe(1);
  });

  it("F-21 AC-037 the log holds only counts and booking ids", async () => {
    const { repositories: r, storage } = await setup([{ id: "b1" }]);
    const entries: DeleteExpiredLogEntry[] = [];
    await deleteExpiredGalleries({
      repositories: r,
      storage,
      now: NOW,
      log: (e) => entries.push(e),
    });
    expect(entries).toEqual([
      { event: "deleted", bookingId: "b1" },
      { event: "finished", counts: { deleted: 1, skipped: 0, failed: 0 } },
    ]);
  });
});
