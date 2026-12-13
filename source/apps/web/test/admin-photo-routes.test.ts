// @vitest-environment node
import type { BookingDocument, PhotoDocument } from "@wcs/core";
import {
  createInMemoryPreviewQueue,
  createMemoryOriginalStore,
  createMemoryPreviewStore,
  createMemoryRepositories,
  type Repositories,
} from "@wcs/server";
import { getServerSession } from "next-auth/next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as startRoute from "../app/api/admin/bookings/[id]/photos/route";
import * as completeRoute from "../app/api/admin/bookings/[id]/photos/[photoId]/complete/route";
import * as photoRoute from "../app/api/admin/bookings/[id]/photos/[photoId]/route";
import * as previewRoute from "../app/api/admin/bookings/[id]/photos/[photoId]/preview/route";
import * as restartRoute from "../app/api/admin/bookings/[id]/photos/[photoId]/restart/route";
import * as retryRoute from "../app/api/admin/bookings/[id]/photos/[photoId]/retry-preview/route";
import { setPhotoStores } from "../app/api/admin/photo-endpoint";
import { setContentRepositories } from "../site/content";

// The admin routes of a session's photos (F-17 AC-004, AC-005, AC-007, AC-013,
// AC-031, AC-041, AC-043): over in-memory repositories and stores, a faked
// session and a fixed clock.

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));

const origin = "https://wildcaninestudios.com";
const now = new Date("2026-12-12T10:00:00.000Z");
const at = now.toISOString();
let repositories: Repositories;
let originals: ReturnType<typeof createMemoryOriginalStore>;
let previews: ReturnType<typeof createMemoryPreviewStore>;
let queue: ReturnType<typeof createInMemoryPreviewQueue>;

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

const photo = (over: Partial<PhotoDocument> = {}): PhotoDocument => ({
  id: "p1",
  type: "photo",
  bookingId: "b1",
  fileName: "dog.jpg",
  sizeBytes: 3,
  contentType: "image/jpeg",
  state: "uploading",
  uploadedAt: at,
  updatedAt: at,
  version: 1,
  ...over,
});

const seed = async (
  status: BookingDocument["status"],
  stored: PhotoDocument = photo(),
) => {
  await repositories.bookings.put(booking(status));
  await repositories.photos.put(stored, null);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("AUTH_SECRET", "secret-value-for-tests-only-0123456789");
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client-id-value");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-client-secret-value");
  vi.stubEnv("AUTH_URL", origin);
  vi.stubEnv("NEXTAUTH_URL", undefined);
  vi.mocked(getServerSession).mockResolvedValue({
    user: { email: "owner@example.com", name: "Pat" },
    expires: "2027-01-05T00:00:00.000Z",
  });
  repositories = createMemoryRepositories();
  originals = createMemoryOriginalStore();
  previews = createMemoryPreviewStore();
  queue = createInMemoryPreviewQueue();
  setContentRepositories(repositories);
  setPhotoStores({ originals, previews, queue });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const send = (method: string, body?: unknown): Request =>
  new Request(`${origin}/api/admin/bookings/b1/photos`, {
    method,
    headers: { "content-type": "application/json", origin },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const forBooking = { params: Promise.resolve({ id: "b1" }) };
const forPhoto = (id = "b1", photoId = "p1") => ({
  params: Promise.resolve({ id, photoId }),
});
const files = [{ name: "dog.jpg", size: 3, type: "image/jpeg" }];

describe("admin photo routes", () => {
  it("F-17 AC-005 turns away a request without the admin session", async () => {
    await seed("confirmed");
    vi.mocked(getServerSession).mockResolvedValue(null);
    const answer = await startRoute.POST(send("POST", { files }), forBooking);
    expect(answer.status).toBe(401);
    expect(
      await repositories.photos.listByBooking("b1", { offset: 0, limit: 10 }),
    ).toMatchObject({ ok: true, value: { total: 1 } });
    const preview = await previewRoute.GET(send("GET"), forPhoto());
    expect(preview.status).toBe(401);
  });

  it("F-17 AC-005 refuses a change without the site's own origin", async () => {
    await seed("confirmed");
    const request = new Request(`${origin}/x`, {
      method: "POST",
      headers: {
        origin: "https://evil.example",
        "content-type": "application/json",
      },
      body: JSON.stringify({ files }),
    });
    expect((await startRoute.POST(request, forBooking)).status).toBe(403);
  });

  it("F-17 AC-007 starts an upload: one link per accepted file, the unsupported one named", async () => {
    await repositories.bookings.put(booking("confirmed"));
    const answer = await startRoute.POST(
      send("POST", {
        files: [...files, { name: "pic.heic", size: 5, type: "image/heic" }],
      }),
      forBooking,
    );
    expect(answer.status).toBe(200);
    const body = (await answer.json()) as unknown as {
      accepted: boolean;
      uploadUrl?: string;
      reason?: string;
    }[];
    expect(body).toHaveLength(2);
    expect(body[0]?.accepted).toBe(true);
    expect(body[0]?.uploadUrl).toContain("permissions=w");
    expect(body[1]).toEqual({ accepted: false, reason: "unsupported_type" });
  });

  it("F-17 AC-004 refuses an upload for a booking that is not confirmed (409)", async () => {
    await repositories.bookings.put(booking("awaiting_deposit"));
    const answer = await startRoute.POST(send("POST", { files }), forBooking);
    expect(answer.status).toBe(409);
    expect(await answer.json()).toEqual({ error: "booking_closed_to_uploads" });
  });

  it("F-17 AC-004 answers 404 for an unknown booking and 400 for a bad body", async () => {
    expect(
      (await startRoute.POST(send("POST", { files }), forBooking)).status,
    ).toBe(404);
    await repositories.bookings.put(booking("confirmed"));
    const bad = await startRoute.POST(
      send("POST", { files: [{ name: 1 }] }),
      forBooking,
    );
    expect(bad.status).toBe(400);
    const notJson = new Request(`${origin}/x`, {
      method: "POST",
      headers: { origin },
      body: "nope",
    });
    expect((await startRoute.POST(notJson, forBooking)).status).toBe(400);
  });

  it("F-17 AC-013 refuses a report for a missing blob (409) and queues once it exists", async () => {
    await seed("confirmed");
    const missing = await completeRoute.POST(send("POST"), forPhoto());
    expect(missing.status).toBe(409);
    expect(await missing.json()).toEqual({ error: "original_missing" });
    expect(queue.messages).toHaveLength(0);

    originals.put("b1/p1", new Uint8Array([1, 2, 3]));
    const done = await completeRoute.POST(send("POST"), forPhoto());
    expect(done.status).toBe(200);
    expect(queue.messages).toHaveLength(1);
  });

  it("F-17 AC-043 answers 404 for a photo of another booking, without a change", async () => {
    await seed("in_editing", photo({ state: "ready" }));
    for (const call of [
      () => photoRoute.DELETE(send("DELETE"), forPhoto("b2")),
      () => completeRoute.POST(send("POST"), forPhoto("b2")),
      () => restartRoute.POST(send("POST"), forPhoto("b2")),
      () => retryRoute.POST(send("POST"), forPhoto("b2")),
      () => previewRoute.GET(send("GET"), forPhoto("b2")),
    ]) {
      expect((await call()).status).toBe(404);
    }
    expect((await repositories.photos.get("p1")).ok).toBe(true);
    expect(
      ((await repositories.photos.get("p1")) as { value: unknown }).value,
    ).not.toBeNull();
  });

  it("F-17 AC-012 gives a new link for an uploading photo and refuses another state", async () => {
    await seed("confirmed");
    const again = await restartRoute.POST(send("POST"), forPhoto());
    expect(again.status).toBe(200);
    expect(((await again.json()) as { uploadUrl: string }).uploadUrl).toContain(
      "permissions=w",
    );
    await repositories.photos.put(photo({ state: "ready", version: 2 }), 1);
    expect((await restartRoute.POST(send("POST"), forPhoto())).status).toBe(
      409,
    );
  });

  it("F-17 AC-033 queues a failed photo again and refuses a ready one", async () => {
    await seed(
      "in_editing",
      photo({ state: "failed", failureReason: "preview_failed" }),
    );
    expect((await retryRoute.POST(send("POST"), forPhoto())).status).toBe(200);
    expect(queue.messages).toHaveLength(1);
    expect((await retryRoute.POST(send("POST"), forPhoto())).status).toBe(409);
  });

  it("F-17 AC-041 removes one photo while unpublished and refuses once published", async () => {
    await seed("in_editing", photo({ state: "ready" }));
    expect((await photoRoute.DELETE(send("DELETE"), forPhoto())).status).toBe(
      200,
    );
    expect(
      ((await repositories.photos.get("p1")) as { value: unknown }).value,
    ).toBeNull();

    await seed("gallery_open", photo({ state: "ready" }));
    const refused = await photoRoute.DELETE(send("DELETE"), forPhoto());
    expect(refused.status).toBe(409);
    expect(await refused.json()).toEqual({ error: "gallery_published" });
    expect(
      ((await repositories.photos.get("p1")) as { value: unknown }).value,
    ).not.toBeNull();
  });

  it("F-17 AC-035 reads one page of rows without any link, and refuses a read without the session", async () => {
    await seed("in_editing", photo({ state: "processing" }));
    await repositories.bookings.put({
      ...booking("in_editing"),
      client: { name: "Sam Ortiz", email: "s@example.com", phone: "1" },
      agreedTime: "2026-12-10T18:00:00.000Z",
      terms: {
        serviceId: "s1",
        name: { en: "Standard", es: "Estándar" },
        sessionMinutes: 45,
        photoCount: 25,
        priceCents: 1000,
        depositCents: 2000,
        extraPhotoCents: 0,
        referralDiscountPercent: 0,
        deliveryDays: 7,
      },
    } as unknown as BookingDocument);
    const read = (page: string) =>
      new Request(`${origin}/api/admin/bookings/b1/photos?page=${page}`);
    const answer = await startRoute.GET(read("1"), forBooking);
    expect(answer.status).toBe(200);
    const body = (await answer.json()) as {
      counts: { total: number; ready: number };
      rows: Record<string, unknown>[];
    };
    expect(body.counts).toMatchObject({ total: 1, processing: 1 });
    expect(body.rows).toHaveLength(1);
    expect(body.rows[0]).not.toHaveProperty("previewUrl");
    const beyond = (await (
      await startRoute.GET(read("9"), forBooking)
    ).json()) as {
      rows: unknown[];
    };
    expect(beyond.rows).toHaveLength(0);
    vi.mocked(getServerSession).mockResolvedValue(null);
    expect((await startRoute.GET(read("1"), forBooking)).status).toBe(401);
  });

  it("F-17 AC-043 has no bulk form: the photo route serves DELETE only, one id per call", async () => {
    const answer = await photoRoute.GET(send("GET"), forPhoto());
    expect(answer.status).toBe(405);
    expect(answer.headers.get("Allow")).toBe("DELETE");
  });

  it("F-17 AC-031 serves the preview of a ready photo to the admin, never cached publicly", async () => {
    await seed("in_editing", photo({ state: "ready" }));
    await previews.put("b1/p1.jpg", new Uint8Array([9, 8]));
    const answer = await previewRoute.GET(send("GET"), forPhoto());
    expect(answer.status).toBe(200);
    expect(answer.headers.get("Content-Type")).toBe("image/jpeg");
    expect(answer.headers.get("Cache-Control")).toBe("private, no-store");
    expect([...new Uint8Array(await answer.arrayBuffer())]).toEqual([9, 8]);
  });

  it("F-17 AC-031 answers 404 for a photo that is not ready or has no preview", async () => {
    await seed("in_editing", photo({ state: "processing" }));
    expect((await previewRoute.GET(send("GET"), forPhoto())).status).toBe(404);
    await repositories.photos.put(photo({ state: "ready", version: 2 }), 1);
    expect((await previewRoute.GET(send("GET"), forPhoto())).status).toBe(404);
  });
});
