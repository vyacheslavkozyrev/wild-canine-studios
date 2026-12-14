import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  PRICING_SETTINGS_ID,
  type BookingDocument,
  type PhotoDocument,
} from "@wcs/core";
import {
  createMemoryPreviewStore,
  createMemoryRepositories,
  sessionPhotos,
  type PhotoReadContext,
  type SessionPhotos,
} from "../src/index.js";

// Session at 2026-12-10 18:00 UTC = 12:00 in Chicago; 5 delivery days: 2026-12-15.
const NOW = new Date("2026-12-12T10:00:00.000Z");
const at = NOW.toISOString();
const page = { offset: 0, limit: 50 };

const booking = (
  status: BookingDocument["status"] = "confirmed",
  over: Partial<BookingDocument> = {},
): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    status,
    client: { name: "Ada Client", email: "a@example.com", phone: "1" },
    preferredTimes: [],
    reschedules: [],
    agreedTime: "2026-12-10T18:00:00.000Z",
    terms: {
      serviceId: "s1",
      name: { en: "Mini", es: "Mini" },
      sessionMinutes: 20,
      photoCount: 5,
      priceCents: 1000,
      depositCents: 2000,
      extraPhotoCents: 0,
      referralDiscountPercent: 0,
      deliveryDays: 5,
    },
    createdAt: at,
    updatedAt: at,
    ...over,
  }) as unknown as BookingDocument;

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

async function setup(doc = booking(), photos: PhotoDocument[] = []) {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(doc);
  for (const p of photos) await repositories.photos.put(p, null);
  const previews = createMemoryPreviewStore();
  const context: PhotoReadContext & { previews: typeof previews } = {
    repositories,
    previews,
    now: NOW,
  };
  return context;
}

async function read(
  context: PhotoReadContext,
  p = page,
): Promise<SessionPhotos> {
  const result = await sessionPhotos("b1", p, context);
  if (result.kind !== "photos") throw new Error(result.kind);
  return result.value;
}

describe("sessionPhotos", () => {
  it("F-17 AC-001 shows the client, the service, its photo count and the agreed time", async () => {
    for (const status of ["confirmed", "in_editing"] as const) {
      const value = await read(await setup(booking(status)));
      expect(value.booking).toEqual({
        clientName: "Ada Client",
        serviceName: "Mini",
        photoCount: 5,
        deliveryDays: 5,
        status,
        agreedTime: "2026-12-10T18:00:00.000Z",
      });
    }
  });

  it("F-17 AC-002 shows the due date from the agreed time and the delivery days, recomputed after a reschedule", async () => {
    const value = await read(await setup());
    expect(value.dueDate).toBe("2026-12-15");
    expect(value.due).toEqual({ kind: "in_days", days: 3 });
    const moved = await read(
      await setup(
        booking("confirmed", { agreedTime: "2026-12-11T18:00:00.000Z" }),
      ),
    );
    expect(moved.dueDate).toBe("2026-12-16");
  });

  it("F-17 AC-002 uses the announced delivery date of a holiday mini", async () => {
    const context = await setup(
      booking("confirmed", {
        holidaySlot: { holidayDateId: "h1", startTime: "10:00" },
      } as Partial<BookingDocument>),
    );
    await context.repositories.holidayDates.put({
      id: "h1",
      type: "holidayDate",
      date: "2026-12-20",
      deliveryDate: "2026-12-30",
      published: true,
      slots: [],
      version: 1,
      updatedAt: at,
    });
    expect((await read(context)).dueDate).toBe("2026-12-30");
  });

  it("F-17 AC-003 says today and overdue in words", async () => {
    const today = await read(
      await setup(
        booking("confirmed", { agreedTime: "2026-12-07T18:00:00.000Z" }),
      ),
    );
    expect(today.due).toEqual({ kind: "today" });
    const late = await read(
      await setup(
        booking("in_editing", { agreedTime: "2026-12-01T18:00:00.000Z" }),
      ),
    );
    expect(late.due).toEqual({ kind: "overdue", days: 6 });
  });

  it.each([
    "requested",
    "awaiting_deposit",
    "declined",
    "cancelled_by_client",
    "cancelled_by_studio",
    "closed",
    "expired",
  ] as const)(
    "F-17 AC-004 gives the %s status as the reason for no upload",
    async (status) => {
      const result = await sessionPhotos(
        "b1",
        page,
        await setup(booking(status)),
      );
      expect(result.kind).toBe("unavailable");
      if (result.kind === "unavailable") {
        expect(result.reason).toBe(status);
        expect(result.booking).toMatchObject({
          clientName: expect.any(String),
          deliveryDays: expect.any(Number),
          status,
        });
      }
    },
  );

  it.each(["gallery_open", "delivered"] as const)(
    "F-17 AC-041 returns the %s list read-only, with header, counts and rows and no due date",
    async (status) => {
      const value = await read(
        await setup(booking(status), [photo("p1"), photo("p2")]),
      );
      expect(value.readOnly).toBe(true);
      expect(value.booking.status).toBe(status);
      expect(value.counts.total).toBe(2);
      expect(value.rows.map((r) => r.id)).toEqual(["p1", "p2"]);
      expect(value.dueDate).toBeUndefined();
      expect(value.due).toBeUndefined();
    },
  );

  it("F-17 AC-041 an unpublished list is not read-only", async () => {
    expect((await read(await setup())).readOnly).toBeUndefined();
  });

  it("F-17 AC-004 reports a missing booking", async () => {
    const result = await sessionPhotos("nope", page, await setup());
    expect(result).toEqual({ kind: "not_found" });
  });

  it("F-17 AC-016 shows a stale upload as failed with Remove only", async () => {
    const old = new Date(NOW.getTime() - 25 * 3_600_000).toISOString();
    const value = await read(
      await setup(booking(), [
        photo("p1", { state: "uploading", updatedAt: old }),
        photo("p2", { state: "uploading" }),
      ]),
    );
    expect(value.rows[0]).toMatchObject({
      state: "failed",
      reason: "upload_incomplete",
      canRetry: false,
    });
    expect(value.rows[1]?.state).toBe("uploading");
    expect(value.counts).toMatchObject({ failed: 1, uploading: 1 });
  });

  it("F-17 AC-030 lists the photos with name, size, state in words and the counts", async () => {
    const value = await read(
      await setup(booking(), [
        photo("p1"),
        photo("p2", { state: "processing" }),
        photo("p3", { state: "failed", failureReason: "preview_failed" }),
        photo("p4", { state: "failed", failureReason: "not_an_image" }),
      ]),
    );
    expect(value.counts).toMatchObject({
      ready: 1,
      processing: 1,
      failed: 2,
      uploading: 0,
      total: 4,
    });
    expect(value.rows.map((r) => [r.fileName, r.sizeBytes, r.state])).toEqual([
      ["p1.jpg", 3, "ready"],
      ["p2.jpg", 3, "processing"],
      ["p3.jpg", 3, "failed"],
      ["p4.jpg", 3, "failed"],
    ]);
    expect(value.rows[2]).toMatchObject({
      reason: "preview_failed",
      canRetry: true,
    });
    expect(value.rows[3]?.canRetry).toBe(false);
  });

  it("F-17 AC-031 gives a preview link to a ready photo only, never the original", async () => {
    const context = await setup(booking(), [
      photo("p1"),
      photo("p2", { state: "processing" }),
    ]);
    await context.previews.put("b1/p1.jpg", new Uint8Array([1]));
    const value = await read(context);
    expect(value.rows[0]?.previewUrl).toContain("b1/p1.jpg");
    expect(value.rows[1]?.previewUrl).toBeUndefined();
  });

  it("F-17 AC-034 returns no rows and a zero count for an empty session", async () => {
    const value = await read(await setup());
    expect(value.rows).toEqual([]);
    expect(value.counts.total).toBe(0);
    expect(value.booking.photoCount).toBe(5);
  });

  it("F-17 AC-035 pages a long list in upload order and counts all of it", async () => {
    const photos = Array.from({ length: 1000 }, (_, i) =>
      photo(`p${String(i).padStart(4, "0")}`),
    );
    const context = await setup(booking(), photos);
    const first = await read(context, { offset: 0, limit: 50 });
    expect(first.rows).toHaveLength(50);
    expect(first.counts.total).toBe(1000);
    const last = await read(context, { offset: 990, limit: 50 });
    expect(last.rows.map((r) => r.id)[9]).toBe("p0999");
    expect(last.rows).toHaveLength(10);
    expect((await read(context, { offset: 0, limit: 5000 })).rows).toHaveLength(
      100,
    );
  });
});

describe("sessionPhotos gallery state", () => {
  const SECRET = "test-secret";
  const withSecret = async (status: BookingDocument["status"]) => {
    const context = await setup(
      booking(status, { pets: [], language: "en" } as Partial<BookingDocument>),
      [photo("p1")],
    );
    return { ...context, linkSecret: SECRET, siteUrl: "https://example.test" };
  };
  const publishAs = async (
    context: Awaited<ReturnType<typeof withSecret>>,
    closesAt: string,
  ) => {
    const { deriveLinkToken, hashSecret } =
      await import("../src/gallery/secrets.js");
    await context.repositories.galleries.put(
      {
        id: "gallery-b1",
        type: "gallery",
        bookingId: "b1",
        linkTokenHash: hashSecret(deriveLinkToken("b1", SECRET)),
        passwordHash: "x",
        passwordVersion: 1,
        publishedAt: at,
        closesAt,
        deleteAfter: closesAt,
        email: { state: "failed", reason: "not_configured" },
        history: [{ kind: "published", by: "admin", at }],
        updatedAt: at,
        version: 1,
      },
      null,
    );
  };

  it("F-18 AC-001 offers Publish gallery in editing and refuses it for confirmed", async () => {
    expect((await read(await withSecret("in_editing"))).publish).toEqual({
      ok: true,
    });
    expect((await read(await withSecret("confirmed"))).publish).toEqual({
      ok: false,
      block: { reason: "not_in_editing" },
    });
  });

  it("F-18 AC-003 gives the confirmation its facts: the email, the language and the close date", async () => {
    const context = await withSecret("in_editing");
    await context.repositories.pricingSettings.put({
      ...DEFAULT_PRICING_SETTINGS,
      id: PRICING_SETTINGS_ID,
      type: "pricingSettings",
      updatedAt: at,
    });
    const value = await read(context);
    expect(value.publishFacts).toMatchObject({
      language: "en",
      windowDays: 60,
    });
    expect(value.publishFacts?.clientEmail).toBe("a@example.com");
    expect(Date.parse(value.publishFacts?.closesAt ?? "")).toBeGreaterThan(
      Date.parse(at),
    );
  });

  it("F-18 AC-002 gives the reason and the blocking count", async () => {
    const none = await setup(booking("in_editing"));
    expect((await read(none)).publish).toEqual({
      ok: false,
      block: { reason: "no_photos" },
    });
    const some = await setup(booking("in_editing"), [
      photo("p1"),
      photo("p2", { state: "processing" }),
      photo("p3", { state: "failed" }),
    ]);
    expect((await read(some)).publish).toMatchObject({
      ok: false,
      block: { reason: "photos_not_ready", blocking: 2 },
    });
  });

  it("F-18 AC-007 AC-010 gives the open gallery state with the link and no secret", async () => {
    const context = await withSecret("gallery_open");
    await publishAs(context, "2027-02-10T10:00:00.000Z");
    const value = await read(context);
    expect(value.publish).toBeUndefined();
    expect(value.gallery).toMatchObject({
      state: "open",
      publishedAt: at,
      closesAt: "2027-02-10T10:00:00.000Z",
      email: { state: "failed", reason: "not_configured" },
      history: [{ kind: "published", by: "admin", at }],
    });
    expect(value.gallery?.link).toMatch(
      /^https:\/\/example\.test\/gallery\/.+/,
    );
    expect(JSON.stringify(value)).not.toContain("passwordHash");
    expect(JSON.stringify(value)).not.toContain("linkTokenHash");
  });

  it("F-18 AC-010 gives a closed gallery with no link", async () => {
    const context = await withSecret("gallery_open");
    await publishAs(context, "2026-12-11T10:00:00.000Z");
    const value = await read(context);
    expect(value.gallery?.state).toBe("closed");
    expect(value.gallery?.link).toBeUndefined();
  });

  it("F-18 AC-010 leaves out the link when the secret is not set", async () => {
    const context = await withSecret("gallery_open");
    await publishAs(context, "2027-02-10T10:00:00.000Z");
    const prior = process.env["GALLERY_COOKIE_SECRET"];
    delete process.env["GALLERY_COOKIE_SECRET"];
    const value = await read({ ...context, linkSecret: undefined });
    if (prior !== undefined) process.env["GALLERY_COOKIE_SECRET"] = prior;
    expect(value.gallery?.state).toBe("open");
    expect(value.gallery?.link).toBeUndefined();
  });

  it("F-18 AC-010 a published booking with no gallery document shows none", async () => {
    expect(
      (await read(await setup(booking("gallery_open")))).gallery,
    ).toBeUndefined();
  });
});
