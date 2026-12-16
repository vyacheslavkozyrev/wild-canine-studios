import { describe, expect, it, vi } from "vitest";
import {
  STUDIO,
  STUDIO_SETTINGS_ID,
  type BookingDocument,
  type GalleryDocument,
  type OrderDocument,
} from "@wcs/core";
import {
  createInMemoryDeliveryZipQueue,
  createMemoryRepositories,
  notConfiguredDeliveryZipQueue,
  readDelivery,
  rebuildZip,
  resendDeliveryEmail,
  type DeliveryAdminContext,
} from "../src/index.js";

const NOW = new Date("2026-12-20T10:00:00.000Z");
const at = NOW.toISOString();
const LATER = new Date("2026-12-21T10:00:00.000Z");

const order = (over: Partial<OrderDocument> = {}): OrderDocument =>
  ({
    id: "order-b1",
    type: "order",
    bookingId: "b1",
    galleryId: "gallery-b1",
    chosenPhotoIds: ["p1"],
    status: "paid",
    paidAt: at,
    delivery: { zipState: "failed", zipReason: "storage_error" },
    history: [
      { kind: "paid", at },
      { kind: "zip_failed", at, reason: "storage_error" },
    ],
    createdAt: at,
    updatedAt: at,
    version: 1,
    ...over,
  }) as unknown as OrderDocument;

async function setup(doc: OrderDocument = order(), sendOk = true) {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put({
    id: "b1",
    type: "booking",
    status: "gallery_open",
    language: "en",
    client: { name: "Ann", email: "ann@x.com", phone: "1" },
    pets: [{ name: "Rex", breed: "B", age: "3" }],
    preferredTimes: [],
    reschedules: [],
    createdAt: at,
    updatedAt: at,
  } as unknown as BookingDocument);
  await repositories.orders.put(doc, null);
  await repositories.galleries.put(
    {
      id: "gallery-b1",
      type: "gallery",
      bookingId: "b1",
      closesAt: "2027-02-12T18:00:00.000Z",
      version: 1,
    } as unknown as GalleryDocument,
    null,
  );
  await repositories.studioSettings.put({
    ...STUDIO,
    id: STUDIO_SETTINGS_ID,
    type: "studioSettings",
    siteUrl: "https://site.test",
    updatedAt: at,
  } as never);
  const queue = createInMemoryDeliveryZipQueue();
  const sendEmail = vi.fn(async (input: unknown) => {
    void input;
    return sendOk
      ? { ok: true as const }
      : { ok: false as const, reason: "send_failed" };
  });
  const context: DeliveryAdminContext = {
    repositories,
    now: NOW,
    zipQueue: queue,
    email: { sendEmail } as never,
    linkSecret: "secret",
  };
  const saved = async () => {
    const found = await repositories.orders.getByBooking("b1");
    return found.ok ? found.value : null;
  };
  return { repositories, queue, sendEmail, context, saved };
}

describe("readDelivery", () => {
  it("F-20 AC-023 AC-029 gives the zip, the email, the queue and the delivery history", async () => {
    const s = await setup(
      order({
        delivery: {
          zipState: "ready",
          zipReadyAt: at,
          zipSizeBytes: 1234,
          emailState: "failed",
          emailReason: "send_failed",
        },
        history: [
          { kind: "selection_changed", at },
          { kind: "paid", at },
          { kind: "zip_ready", at },
        ],
      }),
    );
    const view = await readDelivery("b1", s.context);
    expect(view).toMatchObject({
      zipState: "ready",
      zipSizeBytes: 1234,
      zipReadyAt: at,
      emailState: "failed",
      emailReason: "send_failed",
      queueConfigured: true,
    });
    expect(view?.history.map((h) => h.kind)).toEqual(["paid", "zip_ready"]);
  });

  it("F-20 AC-046 says the queue is not set up", async () => {
    const s = await setup();
    const view = await readDelivery("b1", {
      ...s.context,
      zipQueue: notConfiguredDeliveryZipQueue,
    });
    expect(view?.queueConfigured).toBe(false);
    expect(
      (await readDelivery("b1", { ...s.context, zipQueue: undefined }))
        ?.queueConfigured,
    ).toBe(false);
  });

  it("F-20 AC-023 gives nothing for an unpaid order or a missing one", async () => {
    const s = await setup(order({ status: "selecting" }));
    expect(await readDelivery("b1", s.context)).toBeNull();
    expect(await readDelivery("nope", s.context)).toBeNull();
  });
});

describe("rebuildZip", () => {
  it("F-20 AC-023 a failed zip becomes preparing and one message is queued", async () => {
    const s = await setup();
    expect(await rebuildZip("b1", s.context)).toEqual({ kind: "queued" });
    expect(s.queue.messages).toHaveLength(1);
    expect((await s.saved())?.delivery?.zipState).toBe("preparing");
  });

  it("F-20 AC-023 a zip not started becomes preparing and one message is queued", async () => {
    const s = await setup(order({ delivery: { zipState: "none" } }));
    expect(await rebuildZip("b1", s.context)).toEqual({ kind: "queued" });
    expect(s.queue.messages).toHaveLength(1);
    expect((await s.saved())?.delivery?.zipState).toBe("preparing");
  });

  it.each(["preparing", "ready"] as const)(
    "F-20 AC-023 is refused for a %s zip and queues nothing",
    async (zipState) => {
      const s = await setup(order({ delivery: { zipState } }));
      expect(await rebuildZip("b1", s.context)).toEqual({ kind: "not_failed" });
      expect(s.queue.messages).toHaveLength(0);
      expect((await s.saved())?.delivery?.zipState).toBe(zipState);
    },
  );

  it("F-20 AC-023 is refused for an unpaid order", async () => {
    const s = await setup(order({ status: "selecting" }));
    expect(await rebuildZip("b1", s.context)).toEqual({ kind: "not_paid" });
  });

  it("F-20 AC-046 without a queue the zip stays preparing", async () => {
    const s = await setup();
    const result = await rebuildZip("b1", {
      ...s.context,
      zipQueue: notConfiguredDeliveryZipQueue,
    });
    expect(result).toEqual({ kind: "queued" });
    expect((await s.saved())?.delivery?.zipState).toBe("preparing");
  });

  it("F-20 AC-023 a send failure marks the zip failed again with storage_error", async () => {
    const s = await setup();
    s.queue.failWith = "unavailable";
    expect(await rebuildZip("b1", s.context)).toEqual({ kind: "unavailable" });
    expect((await s.saved())?.delivery).toMatchObject({
      zipState: "failed",
      zipReason: "storage_error",
    });
  });
});

describe("resendDeliveryEmail", () => {
  it("F-20 AC-029 sends again after a sent email and records the new time", async () => {
    const s = await setup(
      order({
        delivery: { zipState: "ready", emailState: "sent", emailSentAt: at },
      }),
    );
    const result = await resendDeliveryEmail("b1", {
      ...s.context,
      now: LATER,
    });
    expect(result).toEqual({ kind: "sent" });
    expect(s.sendEmail).toHaveBeenCalledTimes(1);
    expect((await s.saved())?.delivery).toMatchObject({
      emailState: "sent",
      emailSentAt: LATER.toISOString(),
    });
  });

  it("F-20 AC-029 is refused for an unpaid order and sends nothing", async () => {
    const s = await setup(order({ status: "selecting" }));
    expect(await resendDeliveryEmail("b1", s.context)).toEqual({
      kind: "not_paid",
    });
    expect(s.sendEmail).not.toHaveBeenCalled();
  });

  it("F-20 AC-029 gives the failure code and records it when the send fails", async () => {
    const s = await setup(order(), false);
    expect(await resendDeliveryEmail("b1", s.context)).toEqual({
      kind: "failed",
      reason: "send_failed",
    });
    expect((await s.saved())?.delivery?.emailState).toBe("failed");
  });

  it("F-20 AC-029 without an email service says not configured", async () => {
    const s = await setup();
    expect(
      await resendDeliveryEmail("b1", { ...s.context, email: undefined }),
    ).toEqual({ kind: "failed", reason: "not_configured" });
  });
});
