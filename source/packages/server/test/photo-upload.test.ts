import { describe, expect, it } from "vitest";
import type { BookingDocument } from "@wcs/core";
import {
  completePhotoUpload,
  createInMemoryPreviewQueue,
  createMemoryOriginalStore,
  createMemoryRepositories,
  restartPhotoUpload,
  startPhotoUpload,
  type UploadContext,
} from "../src/index.js";

const NOW = new Date("2026-12-12T10:00:00.000Z");
const at = NOW.toISOString();

const booking = (status: BookingDocument["status"]): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    status,
    preferredTimes: [],
    reschedules: [],
    createdAt: at,
    updatedAt: at,
  }) as unknown as BookingDocument;

async function setup(status: BookingDocument["status"] = "confirmed") {
  const repositories = createMemoryRepositories();
  await repositories.bookings.put(booking(status));
  const originals = createMemoryOriginalStore();
  const queue = createInMemoryPreviewQueue();
  let n = 0;
  const context: UploadContext = {
    repositories,
    originals,
    queue,
    now: NOW,
    newId: () => `p${++n}`,
  };
  return { repositories, originals, queue, context };
}

const jpg = { name: "dog.jpg", size: 3, type: "image/jpeg" };
const state = async (s: Awaited<ReturnType<typeof setup>>, id = "b1") => {
  const found = await s.repositories.bookings.get(id);
  return found.ok ? found.value?.status : undefined;
};

describe("startPhotoUpload", () => {
  it("F-17 AC-007 AC-008 creates an uploading record and a write-only link named from the ids", async () => {
    const s = await setup();
    const out = await startPhotoUpload("b1", [jpg], s.context);
    expect(out).toEqual({
      ok: true,
      value: [
        {
          accepted: true,
          photoId: "p1",
          uploadUrl: expect.stringContaining("b1/p1?permissions=w"),
        },
      ],
    });
    const photo = await s.repositories.photos.get("p1");
    expect(photo.ok && photo.value).toMatchObject({
      state: "uploading",
      fileName: "dog.jpg",
      sizeBytes: 3,
      contentType: "image/jpeg",
    });
    expect(JSON.stringify(out)).not.toContain("dog.jpg");
  });

  it("F-17 AC-009 skips other types and still starts the rest", async () => {
    const s = await setup();
    const out = await startPhotoUpload(
      "b1",
      [
        { name: "a.heic", size: 1, type: "image/heic" },
        { name: "b.gif", size: 1, type: "image/gif" },
        jpg,
      ],
      s.context,
    );
    expect(out.ok && out.value.map((v) => v.accepted)).toEqual([
      false,
      false,
      true,
    ]);
    const list = await s.repositories.photos.listByBooking("b1", {
      offset: 0,
      limit: 10,
    });
    expect(list.ok && list.value.photos).toHaveLength(1);
  });

  it("F-17 AC-010 has no limit on the number or the size of files", async () => {
    const s = await setup();
    const files = Array.from({ length: 300 }, (_, i) => ({
      name: `f${i}.jpg`,
      size: 50 * 1024 ** 3,
      type: "image/jpeg",
    }));
    const out = await startPhotoUpload("b1", files, s.context);
    expect(out.ok && out.value).toHaveLength(300);
  });

  it.each([
    "requested",
    "awaiting_deposit",
    "declined",
    "cancelled_by_client",
    "cancelled_by_studio",
    "closed",
    "expired",
    "gallery_open",
  ] as const)(
    "F-17 AC-004 refuses an upload for a %s booking",
    async (status) => {
      const s = await setup(status);
      expect(await startPhotoUpload("b1", [jpg], s.context)).toEqual({
        ok: false,
        error: "booking_closed_to_uploads",
      });
    },
  );

  it("F-17 AC-004 refuses an unknown booking and a bad request", async () => {
    const s = await setup();
    expect(await startPhotoUpload("zz", [jpg], s.context)).toEqual({
      ok: false,
      error: "not_found",
    });
    for (const bad of ["x", [{ name: "a.jpg" }], [{ ...jpg, size: -1 }]]) {
      expect(await startPhotoUpload("b1", bad, s.context)).toEqual({
        ok: false,
        error: "invalid_input",
      });
    }
  });
});

describe("restartPhotoUpload", () => {
  it("F-17 AC-012 gives a new link for the same record while it is uploading", async () => {
    const s = await setup();
    await startPhotoUpload("b1", [jpg], s.context);
    const out = await restartPhotoUpload("p1", s.context);
    expect(out.ok && out.value.uploadUrl).toContain("b1/p1?permissions=w");
  });

  it("F-17 AC-012 refuses a photo that is not uploading, unknown, or of a closed booking", async () => {
    const s = await setup();
    await startPhotoUpload("b1", [jpg], s.context);
    s.originals.put("b1/p1", new Uint8Array(3));
    await completePhotoUpload("p1", s.context);
    expect(await restartPhotoUpload("p1", s.context)).toEqual({
      ok: false,
      error: "not_uploading",
    });
    expect(await restartPhotoUpload("nope", s.context)).toEqual({
      ok: false,
      error: "not_found",
    });
    const t = await setup();
    await startPhotoUpload("b1", [jpg], t.context);
    await t.repositories.bookings.put(booking("closed"));
    expect(await restartPhotoUpload("p1", t.context)).toEqual({
      ok: false,
      error: "booking_closed_to_uploads",
    });
  });
});

describe("completePhotoUpload", () => {
  it("F-17 AC-013 sets processing and queues the job when the blob has the size sent", async () => {
    const s = await setup();
    await startPhotoUpload("b1", [jpg], s.context);
    s.originals.put("b1/p1", new Uint8Array(3));
    expect(await completePhotoUpload("p1", s.context)).toEqual({
      ok: true,
      value: null,
    });
    const photo = await s.repositories.photos.get("p1");
    expect(photo.ok && photo.value?.state).toBe("processing");
    expect(s.queue.messages).toEqual([
      JSON.stringify({ bookingId: "b1", photoId: "p1" }),
    ]);
  });

  it("F-17 AC-013 refuses a missing or smaller blob and the photo stays uploading", async () => {
    const s = await setup();
    await startPhotoUpload("b1", [jpg], s.context);
    expect(await completePhotoUpload("p1", s.context)).toEqual({
      ok: false,
      error: "original_missing",
    });
    s.originals.put("b1/p1", new Uint8Array(2));
    expect(await completePhotoUpload("p1", s.context)).toEqual({
      ok: false,
      error: "original_missing",
    });
    const photo = await s.repositories.photos.get("p1");
    expect(photo.ok && photo.value?.state).toBe("uploading");
    expect(s.queue.messages).toEqual([]);
    expect(await state(s)).toBe("confirmed");
  });

  it("F-17 AC-014 the first original moves a confirmed booking to in_editing, later ones leave it", async () => {
    const s = await setup();
    await startPhotoUpload("b1", [jpg, jpg], s.context);
    s.originals.put("b1/p1", new Uint8Array(3));
    s.originals.put("b1/p2", new Uint8Array(3));
    await completePhotoUpload("p1", s.context);
    expect(await state(s)).toBe("in_editing");
    expect(await completePhotoUpload("p2", s.context)).toMatchObject({
      ok: true,
    });
    expect(await state(s)).toBe("in_editing");
  });

  it("F-17 AC-014 two uploads finishing together both succeed and the booking moves once", async () => {
    const s = await setup();
    await startPhotoUpload("b1", [jpg, jpg], s.context);
    s.originals.put("b1/p1", new Uint8Array(3));
    s.originals.put("b1/p2", new Uint8Array(3));
    const both = await Promise.all([
      completePhotoUpload("p1", s.context),
      completePhotoUpload("p2", s.context),
    ]);
    expect(both.every((r) => r.ok)).toBe(true);
    expect(await state(s)).toBe("in_editing");
    expect(s.queue.messages).toHaveLength(2);
  });

  it("F-17 AC-015 reporting a finished upload twice queues the job once", async () => {
    const s = await setup();
    await startPhotoUpload("b1", [jpg], s.context);
    s.originals.put("b1/p1", new Uint8Array(3));
    await Promise.all([
      completePhotoUpload("p1", s.context),
      completePhotoUpload("p1", s.context),
    ]);
    await completePhotoUpload("p1", s.context);
    expect(s.queue.messages).toHaveLength(1);
  });

  it("F-17 AC-013 a queue failure keeps the photo uploading so the next report queues again", async () => {
    const s = await setup();
    await startPhotoUpload("b1", [jpg], s.context);
    s.originals.put("b1/p1", new Uint8Array(3));
    s.queue.failWith = "unavailable";
    expect(await completePhotoUpload("p1", s.context)).toEqual({
      ok: false,
      error: "unavailable",
    });
    const photo = await s.repositories.photos.get("p1");
    expect(photo.ok && photo.value?.state).toBe("uploading");
    expect(await state(s)).toBe("confirmed");
    s.queue.failWith = null;
    expect(await completePhotoUpload("p1", s.context)).toMatchObject({
      ok: true,
    });
    expect(s.queue.messages).toHaveLength(1);
  });

  it("F-17 AC-014 a repeated report moves a booking left in confirmed after the first one failed", async () => {
    const s = await setup();
    await startPhotoUpload("b1", [jpg], s.context);
    s.originals.put("b1/p1", new Uint8Array(3));
    await completePhotoUpload("p1", s.context);
    await s.repositories.bookings.put(booking("confirmed"));
    expect(await completePhotoUpload("p1", s.context)).toMatchObject({
      ok: true,
    });
    expect(await state(s)).toBe("in_editing");
    expect(s.queue.messages).toHaveLength(1);
  });

  it("F-17 AC-013 refuses an unknown photo and a closed booking", async () => {
    const s = await setup();
    expect(await completePhotoUpload("nope", s.context)).toEqual({
      ok: false,
      error: "not_found",
    });
    await startPhotoUpload("b1", [jpg], s.context);
    await s.repositories.bookings.put(booking("closed"));
    expect(await completePhotoUpload("p1", s.context)).toEqual({
      ok: false,
      error: "booking_closed_to_uploads",
    });
  });

  it("F-17 AC-044 answers carry no file name, link or message text on failure", async () => {
    const s = await setup();
    await startPhotoUpload("b1", [jpg], s.context);
    const out = await completePhotoUpload("p1", s.context);
    expect(JSON.stringify(out)).not.toMatch(/dog|permissions|memory:/);
  });
});
