import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  PRICING_SETTINGS_ID,
  normalisePassword,
  originalBlobName,
  previewBlobName,
  type BookingDocument,
  type GalleryDocument,
  type OrderDocument,
  type PhotoDocument,
} from "@wcs/core";
import {
  createMemoryDeliveryStore,
  createMemoryPreviewStore,
  createMemoryRepositories,
  createUnconfiguredGateway,
  deriveLinkToken,
  downloadPhoto,
  downloadZip,
  galleryPreview,
  galleryView,
  hashSecret,
  openGallery,
  signUnlock,
  zipBlobName,
} from "../src/index.js";
import { createGalleryAttemptGuard } from "../src/gallery/attempt-guard.js";

// F-21 AC-035: after deletion nothing is issued for the booking, even to a client holding
// the link, the password and a valid unlock cookie; the same when the job has not run yet but
// `deleteAfter` has passed. AC-010: the closed answer says the photos are no longer stored.

const NOW = new Date("2027-12-20T10:00:00.000Z");
const at = "2026-12-14T10:00:00.000Z";
const PAST = "2027-12-14T05:59:59.000Z";
const FUTURE = "2028-02-12T05:59:59.000Z";
const SECRET = "test-link-secret";
const TOKEN = deriveLinkToken("b1", SECRET);
const PASSWORD = "ABCD2345";

const booking = (status: string): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    status,
    language: "en",
    client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
    pets: [],
    agreedTime: "2026-12-05T16:00:00.000Z",
    terms: {
      name: { en: "Mini", es: "Mini" },
      photoCount: 2,
      priceCents: 10000,
      extraPhotoCents: 1000,
    },
    preferredTimes: [],
    reschedules: [],
    createdAt: at,
    updatedAt: at,
  }) as unknown as BookingDocument;

const gallery = (over: Partial<GalleryDocument>): GalleryDocument => ({
  id: "gallery-b1",
  type: "gallery",
  bookingId: "b1",
  linkTokenHash: hashSecret(TOKEN),
  passwordHash: hashSecret(normalisePassword(PASSWORD), new Uint8Array(16)),
  passwordVersion: 2,
  publishedAt: at,
  closesAt: "2027-02-12T05:59:59.000Z",
  deleteAfter: PAST,
  email: { state: "sent", sentAt: at },
  history: [],
  updatedAt: at,
  version: 1,
  ...over,
});

const photo: PhotoDocument = {
  id: "p1",
  type: "photo",
  bookingId: "b1",
  fileName: "p1.jpg",
  sizeBytes: 10,
  contentType: "image/jpeg",
  state: "ready",
  previewWidth: 100,
  previewHeight: 80,
  uploadedAt: at,
  updatedAt: at,
  version: 1,
};

const order = {
  id: "order-b1",
  type: "order",
  bookingId: "b1",
  galleryId: "gallery-b1",
  chosenPhotoIds: ["p1"],
  status: "paid",
  paidAt: at,
  delivery: { zipState: "ready", zipSizeBytes: 5 },
  history: [],
  createdAt: at,
  updatedAt: at,
  version: 1,
} as unknown as OrderDocument;

const cookie = () =>
  signUnlock(
    {
      bookingId: "b1",
      passwordVersion: 2,
      closesAt: new Date(FUTURE),
      path: "/gallery",
    },
    SECRET,
    new Date("2027-12-20T09:00:00.000Z"),
  )?.value;

async function setup(status: string, over: Partial<GalleryDocument>) {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(booking(status));
  await repositories.galleries.put(gallery(over), null);
  await repositories.photos.put(photo, null);
  await repositories.orders.put(order, null);
  await repositories.pricingSettings.put({
    ...DEFAULT_PRICING_SETTINGS,
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    updatedAt: at,
  });
  const previews = createMemoryPreviewStore();
  await previews.put(previewBlobName("b1", "p1"), new Uint8Array([1]));
  const store = createMemoryDeliveryStore();
  store.putOriginal(originalBlobName("b1", "p1"), Uint8Array.from([1]));
  await store.writeZip(
    zipBlobName("b1"),
    (async function* () {
      yield Uint8Array.from([1, 2]);
    })(),
  );
  return { repositories, previews, store, linkSecret: SECRET };
}

const cases = [
  [
    "photos deleted, booking expired",
    "expired",
    { photosDeletedAt: "2027-12-15T05:00:00.000Z" },
  ],
  [
    "photos deleted, booking still marked open",
    "gallery_open",
    { photosDeletedAt: "2027-12-15T05:00:00.000Z", closesAt: FUTURE },
  ],
  [
    "deleteAfter passed, job not run, gallery open",
    "gallery_open",
    { closesAt: FUTURE },
  ],
  ["deleteAfter passed, job not run, order delivered", "delivered", {}],
  [
    "deleteAfter passed, job not run, reopened",
    "gallery_open",
    { reopenedUntil: FUTURE },
  ],
] as const satisfies readonly (readonly [
  string,
  string,
  Partial<GalleryDocument>,
])[];

describe.each(cases)(
  "F-21 AC-035 nothing is issued: %s",
  (_name, status, over) => {
    it("F-21 AC-035 the page lists no preview URL and answers closed with no stored photos", async () => {
      const context = await setup(status, over);
      const result = await galleryView(
        TOKEN,
        cookie(),
        { offset: 0, limit: 50 },
        NOW,
        context,
      );
      expect(result).toMatchObject({
        kind: "closed",
        restoring: { photosStored: false },
      });
      expect(JSON.stringify(result)).not.toContain("previewUrl");
    });

    it("F-21 AC-035 AC-010 opening with the right password gives no cookie, only the closed notice", async () => {
      const context = await setup(status, over);
      const result = await openGallery(TOKEN, PASSWORD, {
        repositories: context.repositories,
        guard: createGalleryAttemptGuard(() => NOW),
        now: NOW,
        linkSecret: SECRET,
        gateway: createUnconfiguredGateway(),
      });
      expect(result).toMatchObject({
        kind: "closed",
        restoring: { photosStored: false },
      });
    });

    it("F-21 AC-035 gives no preview bytes", async () => {
      const context = await setup(status, over);
      const result = await galleryPreview(TOKEN, cookie(), "p1", NOW, context);
      expect(result.kind).toBe("not_found");
    });

    it("F-21 AC-035 gives no single download link", async () => {
      const context = await setup(status, over);
      const result = await downloadPhoto(TOKEN, cookie(), "p1", NOW, context);
      expect(result.kind).toBe("closed");
      expect(result).not.toHaveProperty("url");
    });

    it("F-21 AC-035 gives no zip link", async () => {
      const context = await setup(status, over);
      const result = await downloadZip(TOKEN, cookie(), NOW, context);
      expect(result.kind).toBe("closed");
      expect(result).not.toHaveProperty("url");
    });
  },
);
