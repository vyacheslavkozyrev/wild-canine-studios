import { describe, expect, it } from "vitest";
import {
  normalisePassword,
  originalBlobName,
  type BookingDocument,
  type GalleryDocument,
  type OrderDocument,
  type PhotoDocument,
} from "@wcs/core";
import {
  createMemoryDeliveryStore,
  createMemoryRepositories,
  deriveLinkToken,
  downloadPhoto,
  downloadZip,
  hashSecret,
  signUnlock,
  zipBlobName,
} from "../src/index.js";

const NOW = new Date("2026-12-20T10:00:00.000Z");
const at = "2026-12-14T10:00:00.000Z";
const SECRET = "test-link-secret";
const TOKEN = deriveLinkToken("b1", SECRET);

const booking = (status = "gallery_open"): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    status,
    language: "en",
    client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
    pets: [],
    agreedTime: "2026-12-05T16:00:00.000Z",
    terms: { name: { en: "Mini", es: "Mini" }, photoCount: 2 },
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

const photo = (id: string, state = "ready"): PhotoDocument =>
  ({
    id,
    type: "photo",
    bookingId: "b1",
    fileName: `${id}.jpg`,
    sizeBytes: 10,
    contentType: "image/jpeg",
    state,
    uploadedAt: at,
    updatedAt: at,
    version: 1,
  }) as PhotoDocument;

const order = (over: Record<string, unknown> = {}): OrderDocument =>
  ({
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
    ...over,
  }) as unknown as OrderDocument;

const cookie = () =>
  signUnlock(
    {
      bookingId: "b1",
      passwordVersion: 2,
      closesAt: new Date("2027-02-12T05:59:59.000Z"),
      path: "/gallery",
    },
    SECRET,
    NOW,
  )?.value;

async function setup(
  options: {
    order?: OrderDocument | null;
    status?: string;
    gallery?: Partial<GalleryDocument>;
    withOriginal?: boolean;
    withZip?: boolean;
  } = {},
) {
  const repositories = createMemoryRepositories();
  const store = createMemoryDeliveryStore();
  await repositories.bookings.put(booking(options.status));
  await repositories.galleries.put(gallery(options.gallery), null);
  for (const p of [photo("p1"), photo("p2")])
    await repositories.photos.put(p, null);
  if (options.order !== null)
    await repositories.orders.put(options.order ?? order(), null);
  if (options.withOriginal !== false)
    store.putOriginal(originalBlobName("b1", "p1"), Uint8Array.from([1]));
  if (options.withZip !== false) {
    await store.writeZip(
      zipBlobName("b1"),
      (async function* () {
        yield Uint8Array.from([1, 2]);
      })(),
    );
  }
  return { repositories, store, linkSecret: SECRET };
}

describe("F-20 downloadPhoto", () => {
  it("F-20 AC-001 AC-002 AC-003 gives a short read link named with the file name for a delivered photo", async () => {
    const context = await setup();
    const result = await downloadPhoto(TOKEN, cookie(), "p1", NOW, context);
    expect(result.kind).toBe("link");
    if (result.kind !== "link") return;
    expect(result.url).toContain("permissions=r");
    expect(result.url).toContain("p1.jpg");
    expect(result.url).toContain("2026-12-20T10%3A15%3A00.000Z");
  });

  it("F-20 AC-004 AC-033 refuses a photo that is not in the delivered list", async () => {
    const context = await setup();
    expect(
      (await downloadPhoto(TOKEN, cookie(), "p2", NOW, context)).kind,
    ).toBe("not_found");
    expect(
      (await downloadPhoto(TOKEN, cookie(), "nope", NOW, context)).kind,
    ).toBe("not_found");
  });

  it("F-20 AC-005 refuses without the unlocked cookie or with a wrong token", async () => {
    const context = await setup();
    expect(
      (await downloadPhoto(TOKEN, undefined, "p1", NOW, context)).kind,
    ).toBe("locked");
    expect(
      (await downloadPhoto("bad", cookie(), "p1", NOW, context)).kind,
    ).toBe("not_found");
  });

  it.each([
    ["selecting", "not_paid"],
    ["awaiting_payment", "not_paid"],
  ])("F-20 AC-006 refuses an order that is %s", async (status, expected) => {
    const context = await setup({ order: order({ status }) });
    expect(
      (await downloadPhoto(TOKEN, cookie(), "p1", NOW, context)).kind,
    ).toBe(expected);
  });

  it("F-20 AC-006 refuses a booking with no order", async () => {
    const context = await setup({ order: null });
    expect(
      (await downloadPhoto(TOKEN, cookie(), "p1", NOW, context)).kind,
    ).toBe("not_paid");
  });

  it("F-20 AC-007 AC-008 refuses from the instant the gallery closes and on a closed booking", async () => {
    const context = await setup({
      gallery: { closesAt: "2026-12-20T10:00:00.000Z" },
    });
    expect(
      (await downloadPhoto(TOKEN, cookie(), "p1", NOW, context)).kind,
    ).toBe("closed");
    const closedBooking = await setup({ status: "closed" });
    expect(
      (await downloadPhoto(TOKEN, cookie(), "p1", NOW, closedBooking)).kind,
    ).toBe("closed");
  });

  it("F-20 AC-009 a missing original is photo_missing, distinct from unavailable, and issues no link", async () => {
    const context = await setup({ withOriginal: false });
    expect(
      (await downloadPhoto(TOKEN, cookie(), "p1", NOW, context)).kind,
    ).toBe("photo_missing");
  });

  it("F-20 AC-010 answers unavailable when the repository fails", async () => {
    const context = await setup();
    const broken = {
      ...context,
      repositories: {
        ...context.repositories,
        galleries: {
          ...context.repositories.galleries,
          getByLinkTokenHash: async () => {
            throw new Error("boom");
          },
        },
      },
    };
    expect((await downloadPhoto(TOKEN, cookie(), "p1", NOW, broken)).kind).toBe(
      "unavailable",
    );
  });
});

describe("F-20 downloadZip", () => {
  it("F-20 AC-011 AC-020 gives a short read link named from the session date, with no client data", async () => {
    const context = await setup();
    const result = await downloadZip(TOKEN, cookie(), NOW, context);
    expect(result.kind).toBe("link");
    if (result.kind !== "link") return;
    expect(result.url).toContain("wild-canine-studios-2026-12-05.zip");
    expect(result.url).not.toContain("Ann");
  });

  it.each(["preparing", "failed", "none"])(
    "F-20 AC-011 a zip that is %s is unavailable",
    async (zipState) => {
      const context = await setup({ order: order({ delivery: { zipState } }) });
      expect((await downloadZip(TOKEN, cookie(), NOW, context)).kind).toBe(
        "unavailable",
      );
    },
  );

  it("F-20 AC-021 AC-032 AC-035 refuses locked, unpaid and closed as the photo download does", async () => {
    expect((await downloadZip(TOKEN, undefined, NOW, await setup())).kind).toBe(
      "locked",
    );
    expect(
      (
        await downloadZip(
          TOKEN,
          cookie(),
          NOW,
          await setup({ order: order({ status: "selecting" }) }),
        )
      ).kind,
    ).toBe("not_paid");
    expect(
      (
        await downloadZip(
          TOKEN,
          cookie(),
          NOW,
          await setup({ status: "closed" }),
        )
      ).kind,
    ).toBe("closed");
  });

  it("F-20 AC-011 a missing zip blob is unavailable", async () => {
    const context = await setup({ withZip: false });
    expect((await downloadZip(TOKEN, cookie(), NOW, context)).kind).toBe(
      "unavailable",
    );
  });
});
