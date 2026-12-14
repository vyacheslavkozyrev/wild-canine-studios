import { describe, expect, it } from "vitest";
import {
  normalisePassword,
  previewBlobName,
  type BookingDocument,
  type GalleryDocument,
  type PhotoDocument,
} from "@wcs/core";
import {
  createMemoryPreviewStore,
  createMemoryRepositories,
  deriveLinkToken,
  galleryView,
  hashSecret,
  signUnlock,
  type GalleryViewContext,
} from "../src/index.js";

const NOW = new Date("2026-12-20T10:00:00.000Z");
const at = "2026-12-14T10:00:00.000Z";
const SECRET = "test-link-secret";
const TOKEN = deriveLinkToken("b1", SECRET);

const booking = (
  status: BookingDocument["status"] = "gallery_open",
): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    status,
    language: "es",
    client: { name: "Ann Marie Lee", email: "ann@x.com", phone: "1" },
    pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
    terms: { name: { en: "Mini", es: "Mini sesión" }, photoCount: 10 },
    preferredTimes: [],
    reschedules: [],
    createdAt: at,
    updatedAt: at,
  }) as unknown as BookingDocument;

const gallery = (over: Partial<GalleryDocument> = {}): GalleryDocument => ({
  id: "gallery-b1",
  type: "gallery",
  bookingId: "b1",
  linkTokenHash: hashSecret(TOKEN),
  passwordHash: hashSecret(normalisePassword("ABCD2345"), new Uint8Array(16)),
  passwordVersion: 2,
  publishedAt: at,
  closesAt: "2027-02-12T05:59:59.000Z",
  deleteAfter: "2027-12-14T05:59:59.000Z",
  email: { state: "sent", sentAt: at },
  history: [],
  updatedAt: at,
  version: 1,
  ...over,
});

const photo = (
  id: string,
  state: PhotoDocument["state"],
  uploadedAt: string,
): PhotoDocument => ({
  id,
  type: "photo",
  bookingId: "b1",
  fileName: `${id}.jpg`,
  sizeBytes: 10,
  contentType: "image/jpeg",
  state,
  previewWidth: 1200,
  previewHeight: 800,
  uploadedAt,
  updatedAt: uploadedAt,
  version: 1,
});

const cookieFor = (version = 2) =>
  signUnlock(
    {
      bookingId: "b1",
      passwordVersion: version,
      closesAt: new Date("2027-02-12T05:59:59.000Z"),
      path: "/es/gallery",
    },
    SECRET,
    NOW,
  )?.value;

async function setup(
  options: {
    status?: BookingDocument["status"];
    gallery?: Partial<GalleryDocument>;
    photos?: PhotoDocument[];
  } = {},
) {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(booking(options.status));
  await repositories.galleries.put(gallery(options.gallery), null);
  for (const p of options.photos ?? []) await repositories.photos.put(p, null);
  const previews = createMemoryPreviewStore();
  for (const p of options.photos ?? [])
    await previews.put(previewBlobName("b1", p.id), new Uint8Array([1]));
  const context: GalleryViewContext = {
    repositories,
    previews,
    linkSecret: SECRET,
  };
  return context;
}

const page = { offset: 0, limit: 50 };

describe("F-18 galleryView", () => {
  it("F-18 AC-026 shows the first name, pet, service and photo count from the booking's terms", async () => {
    const context = await setup();
    const result = await galleryView(TOKEN, cookieFor(), page, NOW, context);
    expect(result.kind).toBe("gallery");
    if (result.kind !== "gallery") return;
    expect(result.value).toMatchObject({
      firstName: "Ann",
      petName: "Rex",
      serviceName: "Mini sesión",
      photoCount: 10,
      language: "es",
    });
  });

  it("F-18 AC-027 gives the close date in the client's language", async () => {
    const context = await setup();
    const result = await galleryView(TOKEN, cookieFor(), page, NOW, context);
    if (result.kind !== "gallery") throw new Error("expected gallery");
    expect(result.value.closesAt).toBe("2027-02-12T05:59:59.000Z");
    expect(result.value.closesOn).toBe("jueves, 11 de febrero de 2027");
  });

  it("F-18 AC-030 lists only ready photos in upload order", async () => {
    const context = await setup({
      photos: [
        photo("p3", "ready", "2026-12-15T10:03:00.000Z"),
        photo("p1", "ready", "2026-12-15T10:01:00.000Z"),
        photo("p2", "failed", "2026-12-15T10:02:00.000Z"),
        photo("p4", "processing", "2026-12-15T10:04:00.000Z"),
      ],
    });
    const result = await galleryView(TOKEN, cookieFor(), page, NOW, context);
    if (result.kind !== "gallery") throw new Error("expected gallery");
    expect(result.value.photos.map((p) => p.id)).toEqual(["p1", "p3"]);
    expect(result.value.total).toBe(2);
    expect(result.value.photos[0]).toMatchObject({ width: 1200, height: 800 });
  });

  it("F-18 AC-030 a page of 200 photos is listed whole and a larger limit is capped", async () => {
    const photos = Array.from({ length: 200 }, (_, i) =>
      photo(
        `p${String(i).padStart(3, "0")}`,
        "ready",
        `2026-12-15T10:${String(Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}.000Z`,
      ),
    );
    const context = await setup({ photos });
    const result = await galleryView(
      TOKEN,
      cookieFor(),
      { offset: 0, limit: 5000 },
      NOW,
      context,
    );
    if (result.kind !== "gallery") throw new Error("expected gallery");
    expect(result.value.photos).toHaveLength(200);
    expect(result.value.page.limit).toBe(200);
  });

  it("F-18 AC-029 a preview link is issued for the preview blob only, never an original", async () => {
    const context = await setup({
      photos: [photo("p1", "ready", "2026-12-15T10:01:00.000Z")],
    });
    const result = await galleryView(TOKEN, cookieFor(), page, NOW, context);
    if (result.kind !== "gallery") throw new Error("expected gallery");
    const url = result.value.photos[0]?.previewUrl ?? "";
    expect(url).toContain("b1/p1.jpg");
    expect(url).not.toContain("originals");
    expect(JSON.stringify(result.value)).not.toContain("originals");
  });

  it("F-18 AC-016 a valid cookie does not open a gallery past its close date", async () => {
    const context = await setup({
      gallery: { closesAt: "2026-12-19T10:00:00.000Z" },
      photos: [photo("p1", "ready", "2026-12-15T10:01:00.000Z")],
    });
    const result = await galleryView(TOKEN, cookieFor(), page, NOW, context);
    expect(result).toEqual({
      kind: "closed",
      language: "es",
      closesAt: "2026-12-19T10:00:00.000Z",
    });
  });

  it("F-18 AC-013 a missing, forged or older-version cookie shows the password form", async () => {
    const context = await setup({
      photos: [photo("p1", "ready", "2026-12-15T10:01:00.000Z")],
    });
    for (const cookie of [undefined, "x.y", cookieFor(1)])
      expect(await galleryView(TOKEN, cookie, page, NOW, context)).toEqual({
        kind: "locked",
      });
  });

  it("F-18 AC-030 a page with NaN offset and limit falls back to the defaults", async () => {
    const context = await setup({
      photos: [photo("p1", "ready", "2026-12-15T10:01:00.000Z")],
    });
    const result = await galleryView(
      TOKEN,
      cookieFor(),
      { offset: Number.NaN, limit: Number.NaN },
      NOW,
      context,
    );
    if (result.kind !== "gallery") throw new Error("expected gallery");
    expect(result.value.photos).toHaveLength(1);
    expect(result.value.page).toEqual({ offset: 0, limit: 200 });
  });

  it("F-18 AC-012 an unknown token shows the unknown-link answer", async () => {
    const context = await setup();
    expect(await galleryView("nope", cookieFor(), page, NOW, context)).toEqual({
      kind: "unknown_link",
    });
  });

  it("F-18 AC-033 without the secret the view is unavailable", async () => {
    const context = await setup();
    expect(
      await galleryView(TOKEN, cookieFor(), page, NOW, {
        ...context,
        linkSecret: "",
      }),
    ).toEqual({ kind: "unavailable" });
  });
});
