import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  PRICING_SETTINGS_ID,
  normalisePassword,
  type BookingDocument,
  type GalleryDocument,
} from "@wcs/core";
import {
  closeDueGalleries,
  confirmBalanceOrder,
  createFakePaymentGateway,
  createGalleryAttemptGuard,
  createMemoryRepositories,
  deriveLinkToken,
  downloadPhoto,
  hashSecret,
  openGallery,
  resolveOpenGallery,
  setPhotoSelected,
  startBalancePayment,
  type Repositories,
} from "../src/index.js";

const NOW = new Date("2026-12-20T10:00:00.000Z");
const at = "2026-12-14T10:00:00.000Z";
const SECRET = "test-link-secret";
const PAST = "2026-12-19T10:00:00.000Z";
const FUTURE = "2027-02-12T05:59:59.000Z";

const booking = (
  id: string,
  status: BookingDocument["status"] = "gallery_open",
): BookingDocument =>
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
  linkTokenHash: hashSecret(deriveLinkToken(id, SECRET)),
  passwordHash: hashSecret(normalisePassword("ABCD2345"), new Uint8Array(16)),
  passwordVersion: 1,
  publishedAt: at,
  closesAt: PAST,
  deleteAfter: "2027-12-14T05:59:59.000Z",
  email: { state: "sent", sentAt: at },
  history: [{ kind: "published", by: "admin", at }],
  updatedAt: at,
  version: 1,
  ...over,
});

async function setup(
  entries: {
    id: string;
    status?: BookingDocument["status"];
    gallery?: Partial<GalleryDocument>;
  }[],
) {
  const repositories = createMemoryRepositories();
  await repositories.pricingSettings.put({
    ...DEFAULT_PRICING_SETTINGS,
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    updatedAt: "2026-12-14T10:00:00.000Z",
  });
  for (const e of entries) {
    await repositories.bookings.put(booking(e.id, e.status));
    await repositories.galleries.put(gallery(e.id, e.gallery), null);
  }
  return repositories;
}

const statusOf = async (r: Repositories, id: string) => {
  const found = await r.bookings.get(id);
  return found.ok ? found.value?.status : undefined;
};
const galleryOf = async (r: Repositories, id: string) => {
  const found = await r.galleries.getByBooking(id);
  return found.ok ? found.value : null;
};

describe("closeDueGalleries", () => {
  it("F-21 AC-003 closes a gallery past its close time, records closedAt and the history, and leaves photos and order alone", async () => {
    const r = await setup([{ id: "b1" }]);
    const photo = {
      id: "p1",
      type: "photo",
      bookingId: "b1",
      fileName: "p1.jpg",
      sizeBytes: 3,
      contentType: "image/jpeg",
      state: "ready",
      uploadedAt: at,
      updatedAt: at,
      version: 1,
    } as const;
    await r.photos.put(photo, null);
    const result = await closeDueGalleries({ repositories: r, now: NOW });
    expect(result).toMatchObject({ closed: 1, skipped: 0, failed: 0 });
    expect(await statusOf(r, "b1")).toBe("closed");
    const stored = await galleryOf(r, "b1");
    expect(stored).toMatchObject({ closedAt: NOW.toISOString(), version: 2 });
    expect(stored?.history.at(-1)).toEqual({
      kind: "closed",
      by: "system",
      at: NOW.toISOString(),
    });
    const kept = await r.photos.get("p1");
    expect(kept.ok && kept.value).toEqual(photo);
  });

  it("F-21 AC-001 closes a delivered gallery and leaves open, closed and unpublished ones", async () => {
    const r = await setup([
      { id: "d1", status: "delivered" },
      { id: "o1", gallery: { closesAt: FUTURE } },
      { id: "c1", status: "closed" },
      { id: "e1", status: "in_editing" },
    ]);
    const result = await closeDueGalleries({ repositories: r, now: NOW });
    expect(result.closed).toBe(1);
    expect(await statusOf(r, "d1")).toBe("closed");
    expect(await statusOf(r, "o1")).toBe("gallery_open");
    expect(await statusOf(r, "e1")).toBe("in_editing");
    expect((await galleryOf(r, "c1"))?.version).toBe(1);
  });

  it("F-21 AC-001 a reopened gallery is closed by its reopenedUntil, not closesAt", async () => {
    const r = await setup([
      { id: "r1", gallery: { reopenedUntil: FUTURE } },
      { id: "r2", gallery: { closesAt: FUTURE, reopenedUntil: PAST } },
    ]);
    await closeDueGalleries({ repositories: r, now: NOW });
    expect(await statusOf(r, "r1")).toBe("gallery_open");
    expect(await statusOf(r, "r2")).toBe("closed");
  });

  it("F-21 AC-004 a second run changes nothing and raises no error", async () => {
    const r = await setup([{ id: "b1" }]);
    await closeDueGalleries({ repositories: r, now: NOW });
    const before = await galleryOf(r, "b1");
    const again = await closeDueGalleries({ repositories: r, now: NOW });
    expect(again).toMatchObject({ closed: 0, skipped: 0, failed: 0 });
    expect(await galleryOf(r, "b1")).toEqual(before);
  });

  it("F-21 AC-004 a gallery stored closed but whose booking was not moved gets one history entry only", async () => {
    const r = await setup([
      {
        id: "b1",
        gallery: {
          closedAt: "2026-12-19T12:00:00.000Z",
          history: [
            { kind: "published", by: "admin", at },
            { kind: "closed", by: "system", at: "2026-12-19T12:00:00.000Z" },
          ],
        },
      },
    ]);
    await closeDueGalleries({ repositories: r, now: NOW });
    expect(await statusOf(r, "b1")).toBe("closed");
    expect((await galleryOf(r, "b1"))?.history).toHaveLength(2);
  });

  it("F-21 AC-004 a gallery closed once and restored is closed again with a new entry", async () => {
    const r = await setup([
      {
        id: "b1",
        gallery: {
          closedAt: "2026-12-10T12:00:00.000Z",
          reopenedUntil: PAST,
          closesAt: "2026-12-09T10:00:00.000Z",
        },
      },
    ]);
    await closeDueGalleries({ repositories: r, now: NOW });
    expect(await statusOf(r, "b1")).toBe("closed");
    expect((await galleryOf(r, "b1"))?.history.at(-1)?.kind).toBe("closed");
  });

  it("F-21 AC-005 a write error on one gallery is counted, the others close, and the next run takes it up", async () => {
    const r = await setup([{ id: "b1" }, { id: "b2" }]);
    const put = r.galleries.put.bind(r.galleries);
    let broken = true;
    r.galleries.put = async (document, expected) =>
      broken && document.bookingId === "b1"
        ? { ok: false, error: { code: "unavailable", documentType: "gallery" } }
        : put(document, expected);
    const logged: unknown[] = [];
    const first = await closeDueGalleries({
      repositories: r,
      now: NOW,
      log: (entry) => logged.push(entry),
    });
    expect(first).toMatchObject({ closed: 1, failed: 1, failedIds: ["b1"] });
    expect(await statusOf(r, "b2")).toBe("closed");
    expect(await statusOf(r, "b1")).toBe("gallery_open");
    expect(JSON.stringify(logged)).not.toContain("ann@x.com");
    broken = false;
    const second = await closeDueGalleries({ repositories: r, now: NOW });
    expect(second).toMatchObject({ closed: 1, failed: 0 });
    expect(await statusOf(r, "b1")).toBe("closed");
  });

  it("F-21 AC-005 a throwing repository is counted as a failure and never thrown", async () => {
    const r = await setup([{ id: "b1" }]);
    r.bookings.putIfStatus = async () => {
      throw new Error("boom");
    };
    const result = await closeDueGalleries({ repositories: r, now: NOW });
    expect(result).toMatchObject({ closed: 0, failed: 1 });
  });

  it("F-21 AC-005 a list failure is reported and nothing is closed", async () => {
    const r = await setup([{ id: "b1" }]);
    r.galleries.list = async () => ({
      ok: false,
      error: { code: "unavailable", documentType: "gallery" },
    });
    const result = await closeDueGalleries({ repositories: r, now: NOW });
    expect(result).toMatchObject({ listed: false, closed: 0 });
  });
});

describe("a gallery the job has not closed yet", () => {
  it("F-21 AC-007 the page, selection and download refuse it by the dates", async () => {
    const r = await setup([{ id: "b1" }]);
    const token = deriveLinkToken("b1", SECRET);
    expect(
      (
        await openGallery(token, "ABCD2345", {
          repositories: r,
          guard: createGalleryAttemptGuard(() => NOW),
          now: NOW,
          address: "1.1.1.1",
          linkSecret: SECRET,
        })
      ).kind,
    ).toBe("closed");
    expect(
      (
        await resolveOpenGallery(token, undefined, NOW, {
          repositories: r,
          linkSecret: SECRET,
        })
      ).kind,
    ).toBe("closed");
    expect(
      await downloadPhoto(token, undefined, "p1", NOW, {
        repositories: r,
        store: {} as never,
        linkSecret: SECRET,
      }),
    ).toEqual({ kind: "closed" });
    expect(await statusOf(r, "b1")).toBe("gallery_open");
  });

  it("F-21 AC-007 selection and both payment paths refuse it and store no order", async () => {
    const r = await setup([{ id: "b1" }]);
    const token = deriveLinkToken("b1", SECRET);
    const context = {
      repositories: r,
      gateway: createFakePaymentGateway(),
      linkSecret: SECRET,
    };
    expect(
      await setPhotoSelected(token, undefined, "p1", true, NOW, context),
    ).toEqual({ kind: "closed" });
    expect(await startBalancePayment(token, undefined, NOW, context)).toEqual({
      kind: "closed",
    });
    expect(await confirmBalanceOrder(token, undefined, NOW, context)).toEqual({
      kind: "closed",
    });
    const order = await r.orders.getByBooking("b1");
    expect(order.ok && order.value).toBeNull();
  });
});
