import { describe, expect, it } from "vitest";
import {
  normalisePassword,
  type BookingDocument,
  type GalleryDocument,
  type PaymentDocument,
} from "@wcs/core";
import {
  createMemoryRepositories,
  hashSecret,
  listBookingRequests,
  readGalleryLifecycle,
  type Repositories,
} from "../src/index.js";

const at = "2026-12-14T10:00:00.000Z";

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
    serviceId: "svc",
    childrenFirstNames: [],
    otherAdults: [],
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
  linkTokenHash: hashSecret(`token-${id}`),
  passwordHash: hashSecret(normalisePassword("ABCD2345"), new Uint8Array(16)),
  passwordVersion: 1,
  publishedAt: at,
  closesAt: "2027-02-12T05:59:59.000Z",
  deleteAfter: "2027-12-14T05:59:59.000Z",
  email: { state: "sent", sentAt: at },
  history: [{ kind: "published", by: "admin", at }],
  updatedAt: at,
  version: 1,
  ...over,
});

const payment = (
  id: string,
  over: Partial<PaymentDocument> = {},
): PaymentDocument => ({
  id,
  type: "payment",
  bookingId: "b1",
  kind: "restoring",
  stripeEventIds: [],
  amountCents: 2500,
  status: "succeeded",
  at,
  createdAt: at,
  updatedAt: at,
  ...over,
});

async function setup(
  status: BookingDocument["status"],
  over: Partial<GalleryDocument> = {},
): Promise<Repositories> {
  const r = createMemoryRepositories();
  await r.bookings.put(booking("b1", status));
  await r.galleries.put(gallery("b1", over), null);
  return r;
}

const read = async (r: Repositories) => {
  const result = await readGalleryLifecycle("b1", { repositories: r });
  if (!result.ok || result.value === null) throw new Error("no lifecycle");
  return result.value;
};

describe("readGalleryLifecycle", () => {
  it.each([
    ["open", "gallery_open", {}, "open"],
    ["delivered, still open", "delivered", {}, "open"],
    ["closed", "closed", { closedAt: at }, "closed"],
    [
      "restored",
      "gallery_open",
      { reopenedUntil: "2027-01-20T05:59:59.000Z" },
      "restored",
    ],
    [
      "closed again after a restoring",
      "closed",
      { reopenedUntil: "2027-01-20T05:59:59.000Z" },
      "closed",
    ],
    ["photos deleted", "closed", { photosDeletedAt: at }, "photos_deleted"],
  ] as const)(
    "F-21 AC-045 shows the dates and the status %s",
    async (_name, status, over, expected) => {
      const view = await read(await setup(status, over));
      expect(view).toMatchObject({
        status: expected,
        publishedAt: at,
        closesAt: "2027-02-12T05:59:59.000Z",
        deleteAfter: "2027-12-14T05:59:59.000Z",
        ...("reopenedUntil" in over && {
          reopenedUntil: over.reopenedUntil,
        }),
      });
      expect(view.photosDeletedAt).toBe(
        "photosDeletedAt" in over ? at : undefined,
      );
    },
  );

  it("F-21 AC-046 lists the restoring payments and flags one that needs a refund", async () => {
    const r = await setup("gallery_open");
    await r.payments.put(payment("p1"));
    await r.payments.put(
      payment("p2", {
        at: "2026-12-15T10:00:00.000Z",
        needsRefund: "gallery_open",
        stripePaymentIntentId: "pi_2",
      }),
    );
    await r.payments.put(payment("d1", { kind: "deposit" }));
    const view = await read(r);
    expect(view.restoringPayments).toEqual([
      { id: "p1", amountCents: 2500, status: "succeeded", at },
      {
        id: "p2",
        amountCents: 2500,
        status: "succeeded",
        at: "2026-12-15T10:00:00.000Z",
        needsRefund: "gallery_open",
      },
    ]);
  });

  it.each(["pending", "succeeded"] as const)(
    "F-21 AC-046 a %s refund of the payment clears the needs-refund flag",
    async (status) => {
      const r = await setup("closed", { photosDeletedAt: at });
      await r.payments.put(
        payment("p1", {
          needsRefund: "photos_deleted",
          stripePaymentIntentId: "pi_1",
        }),
      );
      await r.payments.put(
        payment("r1", {
          kind: "refund",
          status,
          stripePaymentIntentId: "pi_1",
        }),
      );
      expect((await read(r)).restoringPayments).toEqual([
        { id: "p1", amountCents: 2500, status: "succeeded", at },
      ]);
    },
  );

  it("F-21 AC-046 a failed refund leaves the flag", async () => {
    const r = await setup("closed", { photosDeletedAt: at });
    await r.payments.put(
      payment("p1", {
        needsRefund: "photos_deleted",
        stripePaymentIntentId: "pi_1",
      }),
    );
    await r.payments.put(
      payment("r1", {
        kind: "refund",
        status: "failed",
        stripePaymentIntentId: "pi_1",
      }),
    );
    expect((await read(r)).restoringPayments[0]?.needsRefund).toBe(
      "photos_deleted",
    );
  });

  it("F-21 AC-046 shows the reminder history with kind, time, state and reason, and no address", async () => {
    const r = await setup("gallery_open", {
      reminders: [
        {
          kind: "closing",
          forDate: "2027-02-12T05:59:59.000Z",
          state: "sent",
          at,
        },
        {
          kind: "deletion",
          forDate: "2027-12-14T05:59:59.000Z",
          state: "failed",
          reason: "not_configured",
          at: "2026-12-16T10:00:00.000Z",
        },
      ],
    });
    const view = await read(r);
    expect(view.reminders).toEqual([
      {
        kind: "closing",
        forDate: "2027-02-12T05:59:59.000Z",
        state: "sent",
        at,
      },
      {
        kind: "deletion",
        forDate: "2027-12-14T05:59:59.000Z",
        state: "failed",
        reason: "not_configured",
        at: "2026-12-16T10:00:00.000Z",
      },
    ]);
    expect(JSON.stringify(view)).not.toContain("ann@x.com");
  });

  it("F-21 AC-048 a booking with deleted photos exposes the date and no photo or preview", async () => {
    const r = await setup("closed", { photosDeletedAt: at });
    const view = await read(r);
    expect(view.status).toBe("photos_deleted");
    expect(view.photosDeletedAt).toBe(at);
    expect(Object.keys(view).sort()).toEqual(
      [
        "closesAt",
        "deleteAfter",
        "photosDeletedAt",
        "publishedAt",
        "reminders",
        "restoringPayments",
        "status",
      ].sort(),
    );
  });

  it("F-21 AC-047 a booking without a published gallery has no lifecycle; an unknown one is not found", async () => {
    const r = createMemoryRepositories();
    await r.bookings.put(booking("b1"));
    expect(await readGalleryLifecycle("b1", { repositories: r })).toEqual({
      ok: true,
      value: null,
    });
    expect(await readGalleryLifecycle("nope", { repositories: r })).toEqual({
      ok: false,
      error: "not_found",
    });
  });
});

describe("listBookingRequests gallery fields", () => {
  it("F-21 AC-047 shows the status and dates for a session with a gallery and none for one without", async () => {
    const r = await setup("closed", {
      closedAt: at,
      photosDeletedAt: at,
    });
    await r.bookings.put(booking("b2", "confirmed"));
    const result = await listBookingRequests(
      { repositories: r },
      { filter: "all" },
    );
    if (!result.ok) throw new Error("unavailable");
    const rows = new Map(result.value.map((row) => [row.id, row]));
    expect(rows.get("b1")?.gallery).toEqual({
      status: "photos_deleted",
      closesAt: "2027-02-12T05:59:59.000Z",
      deleteAfter: "2027-12-14T05:59:59.000Z",
      photosDeletedAt: at,
    });
    expect(rows.get("b2")).toBeDefined();
    expect(rows.get("b2")).not.toHaveProperty("gallery");
  });
});
