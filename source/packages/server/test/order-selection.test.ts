import { describe, expect, it } from "vitest";
import {
  attachCheckoutSession,
  freezeOrder,
  newOrder,
  normalisePassword,
  type BookingDocument,
  type GalleryDocument,
  type OrderDocument,
  type PhotoDocument,
} from "@wcs/core";
import {
  createFakePaymentGateway,
  createMemoryRepositories,
  deriveLinkToken,
  hashSecret,
  readSelection,
  setPhotoSelected,
  signUnlock,
  type SelectionContext,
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
    language: "en",
    client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
    pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
    terms: {
      name: { en: "Mini", es: "Mini" },
      photoCount: 2,
      priceCents: 10000,
      extraPhotoCents: 1500,
    },
    preferredTimes: [],
    reschedules: [],
    createdAt: at,
    updatedAt: at,
  }) as unknown as BookingDocument;

const gallery = (): GalleryDocument => ({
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
});

const photo = (
  id: string,
  state: PhotoDocument["state"] = "ready",
  bookingId = "b1",
): PhotoDocument => ({
  id,
  type: "photo",
  bookingId,
  fileName: `${id}.jpg`,
  sizeBytes: 10,
  contentType: "image/jpeg",
  state,
  uploadedAt: at,
  updatedAt: at,
  version: 1,
});

const cookie = (version = 2) =>
  signUnlock(
    {
      bookingId: "b1",
      passwordVersion: version,
      closesAt: new Date("2027-02-12T05:59:59.000Z"),
      path: "/en/gallery",
    },
    SECRET,
    NOW,
  )?.value;

async function setup(status: BookingDocument["status"] = "gallery_open") {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(booking(status));
  await repositories.galleries.put(gallery(), null);
  for (const p of [
    photo("p1"),
    photo("p2"),
    photo("p3"),
    photo("p4", "processing"),
    photo("x1", "ready", "other"),
  ])
    await repositories.photos.put(p, null);
  const gateway = createFakePaymentGateway();
  const context: SelectionContext = {
    repositories,
    gateway,
    linkSecret: SECRET,
  };
  return { repositories, gateway, context };
}

const tick = (
  context: SelectionContext,
  photoId: string,
  selected = true,
  ...rest: [string | undefined] | []
) =>
  setPhotoSelected(
    TOKEN,
    rest.length === 0 ? cookie() : rest[0],
    photoId,
    selected,
    NOW,
    context,
  );

const chosen = async (context: SelectionContext) => {
  const result = await readSelection(TOKEN, cookie(), NOW, context);
  return result.kind === "selection" ? result.selection.photoIds : undefined;
};

describe("F-19 selection change functions", () => {
  it("F-19 AC-002 stores a change at once and a later read, even from another device, returns it", async () => {
    const { context } = await setup();
    expect(await chosen(context)).toEqual([]);
    expect((await tick(context, "p1")).kind).toBe("saved");
    await tick(context, "p2");
    await tick(context, "p1", false);
    expect(await chosen(context)).toEqual(["p2"]);
  });

  it.each([
    ["a foreign photo", "x1"],
    ["an unknown photo", "nope"],
    ["a photo not ready", "p4"],
    ["an id with a bad shape", "../p1"],
  ])("F-19 AC-003 refuses %s and changes nothing", async (_name, id) => {
    const { context } = await setup();
    await tick(context, "p1");
    expect((await tick(context, id)).kind).toBe("photo_not_found");
    expect(await chosen(context)).toEqual(["p1"]);
  });

  it("F-19 AC-004 keeps one entry for a repeated tick and an untick of a photo not chosen", async () => {
    const { context, repositories } = await setup();
    await tick(context, "p1");
    const before = await repositories.orders.getByBooking("b1");
    await tick(context, "p1");
    await tick(context, "p2", false);
    expect(await chosen(context)).toEqual(["p1"]);
    const after = await repositories.orders.getByBooking("b1");
    expect(after.ok && after.value?.version).toBe(
      before.ok && before.value?.version,
    );
  });

  it("F-19 AC-004 keeps every photo when two changes run at once", async () => {
    const { context } = await setup();
    await Promise.all([tick(context, "p1"), tick(context, "p2")]);
    await Promise.all([tick(context, "p3"), tick(context, "p3")]);
    expect([...((await chosen(context)) ?? [])].sort()).toEqual([
      "p1",
      "p2",
      "p3",
    ]);
  });

  it("F-19 AC-005 refuses a missing, wrong or old cookie, an unknown link and a closed gallery", async () => {
    const { context, repositories } = await setup();
    expect((await tick(context, "p1", true, undefined)).kind).toBe("locked");
    expect((await tick(context, "p1", true, "junk")).kind).toBe("locked");
    expect((await tick(context, "p1", true, cookie(1))).kind).toBe("locked");
    expect(
      (await setPhotoSelected("nope", cookie(), "p1", true, NOW, context)).kind,
    ).toBe("unknown_link");
    expect(await chosen(context)).toEqual([]);

    const closed = await setup("closed");
    expect((await tick(closed.context, "p1")).kind).toBe("closed");
    const late = await setPhotoSelected(
      TOKEN,
      cookie(),
      "p1",
      true,
      new Date("2027-03-01T00:00:00.000Z"),
      context,
    );
    expect(late.kind).toBe("closed");
    const stored = await repositories.orders.getByBooking("b1");
    expect(stored.ok && stored.value).toBeNull();
  });

  it("F-19 AC-005 and AC-025 refuse a change once the order is paid", async () => {
    const { context, repositories } = await setup();
    const paid: OrderDocument = {
      ...newOrder({ bookingId: "b1", galleryId: "gallery-b1", now: at }),
      chosenPhotoIds: ["p1"],
      status: "paid",
      paidAt: at,
      version: 3,
    };
    await repositories.orders.put(paid, null);
    expect((await tick(context, "p2")).kind).toBe("order_paid");
    expect((await tick(context, "p1", false)).kind).toBe("order_paid");
    expect(await chosen(context)).toEqual(["p1"]);
  });

  it("F-19 AC-006 accepts a selection up to every ready photo, with no payment", async () => {
    const { context, gateway } = await setup();
    for (const id of ["p1", "p2", "p3"]) await tick(context, id);
    expect(await chosen(context)).toEqual(["p1", "p2", "p3"]);
    expect(gateway.balanceCheckouts).toHaveLength(0);
  });

  async function awaitingPayment() {
    const s = await setup();
    const base = {
      ...newOrder({ bookingId: "b1", galleryId: "gallery-b1", now: at }),
      chosenPhotoIds: ["p1", "p2"],
    };
    const frozen = freezeOrder(base, {
      terms: {
        priceCents: 10000,
        photoCount: 2,
        extraPhotoCents: 1500,
        referralDiscountPercent: 0,
      },
      referred: false,
      depositPaidCents: 2000,
      readyPhotoCount: 3,
      now: at,
    });
    if (!frozen.ok) throw new Error("freeze failed");
    const attached = attachCheckoutSession(frozen.value, {
      sessionId: "cs_1",
      expiresAt: "2026-12-21T10:00:00.000Z",
      now: at,
    });
    if (!attached.ok) throw new Error("attach failed");
    await s.repositories.orders.put({ ...attached.value, version: 1 }, null);
    return s;
  }

  it("F-19 AC-022 and AC-023 a change while a session is open expires it and makes the order editable again", async () => {
    const { context, gateway, repositories } = await awaitingPayment();
    expect((await tick(context, "p3")).kind).toBe("saved");
    expect(gateway.expired).toEqual(["cs_1"]);
    const stored = await repositories.orders.getByBooking("b1");
    expect(stored.ok && stored.value).toMatchObject({
      status: "selecting",
      chosenPhotoIds: ["p1", "p2", "p3"],
      voided: { sessionId: "cs_1" },
    });
    expect(stored.ok && stored.value?.checkoutSessionId).toBeUndefined();
  });

  it("F-19 AC-023 a repeated tick that changes nothing leaves the session open", async () => {
    const { context, gateway } = await awaitingPayment();
    await tick(context, "p1");
    expect(gateway.expired).toEqual([]);
  });

  it("F-19 AC-023 a failed expiry does not fail the change", async () => {
    const { context, gateway } = await awaitingPayment();
    gateway.failWith("unreachable");
    expect((await tick(context, "p3")).kind).toBe("saved");
  });

  it("F-19 AC-044 answers unavailable without a secret and never throws on a storage fault", async () => {
    const { context } = await setup();
    const none = await setPhotoSelected(TOKEN, cookie(), "p1", true, NOW, {
      ...context,
      linkSecret: "",
    });
    expect(none.kind).toBe("unavailable");
    const broken = {
      ...context,
      repositories: {
        ...context.repositories,
        orders: {
          ...context.repositories.orders,
          getByBooking: async () => {
            throw new Error("down");
          },
        },
      },
    };
    expect((await tick(broken, "p1")).kind).toBe("unavailable");
  });
});
