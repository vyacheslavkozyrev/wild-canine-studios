// @vitest-environment node
import {
  normalisePassword,
  originalBlobName,
  type BookingDocument,
  type GalleryDocument,
  type OrderDocument,
  type PhotoDocument,
} from "@wcs/core";
import {
  createInMemoryDeliveryZipQueue,
  createMemoryDeliveryStore,
  createMemoryRepositories,
  deriveLinkToken,
  hashSecret,
  signUnlock,
  zipBlobName,
  type InMemoryDeliveryZipQueue,
  type MemoryDeliveryStore,
  type Repositories,
} from "@wcs/server";
import { getServerSession } from "next-auth/next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as rebuildRoute from "../app/api/admin/bookings/[id]/delivery/rebuild/route";
import * as resendRoute from "../app/api/admin/bookings/[id]/delivery/resend-email/route";
import * as downloadRoute from "../app/api/gallery/[token]/download/route";
import * as zipRoute from "../app/api/gallery/[token]/download-zip/route";
import { setContentRepositories } from "../site/content";

// The delivery routes (F-20 AC-005, AC-006, AC-007, AC-021, AC-023, AC-029, AC-044): over
// in-memory repositories, store and queue, a faked session and a fixed clock.

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
const fakes = vi.hoisted(() => ({
  store: undefined as MemoryDeliveryStore | undefined,
  queue: undefined as InMemoryDeliveryZipQueue | undefined,
  emailOk: true,
}));
vi.mock("@wcs/server", async (original) => ({
  ...(await original<typeof import("@wcs/server")>()),
  createDeliveryStore: () => fakes.store,
  createDeliveryZipQueue: () => fakes.queue,
}));
vi.mock("../app/api/book/book-endpoint", async (original) => ({
  ...(await original<typeof import("../app/api/book/book-endpoint")>()),
  emailService: () => ({
    sendEmail: async () =>
      fakes.emailOk ? { ok: true } : { ok: false, reason: "not_configured" },
  }),
}));

const origin = "https://wildcaninestudios.com";
const now = new Date("2026-12-20T10:00:00.000Z");
const at = "2026-12-14T10:00:00.000Z";
const SECRET = "test-link-secret";
const TOKEN = deriveLinkToken("b1", SECRET);
let repositories: Repositories;

const booking = {
  id: "b1",
  type: "booking",
  status: "gallery_open",
  language: "en",
  client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
  pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
  agreedTime: "2026-12-05T16:00:00.000Z",
  preferredTimes: [],
  reschedules: [],
  createdAt: at,
  updatedAt: at,
} as unknown as BookingDocument;

const gallery: GalleryDocument = {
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
};

const photo: PhotoDocument = {
  id: "p1",
  type: "photo",
  bookingId: "b1",
  fileName: "dog.jpg",
  sizeBytes: 10,
  contentType: "image/jpeg",
  state: "ready",
  uploadedAt: at,
  updatedAt: at,
  version: 1,
};

const order = (
  status: string,
  delivery: Record<string, unknown> = { zipState: "ready", zipSizeBytes: 5 },
): OrderDocument =>
  ({
    id: "order-b1",
    type: "order",
    bookingId: "b1",
    galleryId: "gallery-b1",
    chosenPhotoIds: ["p1"],
    status,
    paidAt: at,
    delivery,
    history: [],
    createdAt: at,
    updatedAt: at,
    version: 1,
  }) as unknown as OrderDocument;

const cookie = (): string =>
  `wcs_gallery=${
    signUnlock(
      {
        bookingId: "b1",
        passwordVersion: 2,
        closesAt: new Date(gallery.closesAt),
        path: "/en/gallery",
      },
      SECRET,
      now,
    )?.value ?? ""
  }`;

async function setup(stored: OrderDocument | null = order("paid")) {
  repositories = createMemoryRepositories();
  setContentRepositories(repositories);
  fakes.store = createMemoryDeliveryStore();
  fakes.queue = createInMemoryDeliveryZipQueue();
  fakes.emailOk = true;
  await repositories.bookings.put(booking);
  await repositories.galleries.put(gallery, null);
  await repositories.photos.put(photo, null);
  if (stored !== null) await repositories.orders.put(stored, null);
  fakes.store.putOriginal(originalBlobName("b1", "p1"), Uint8Array.from([1]));
  await fakes.store.writeZip(
    zipBlobName("b1"),
    (async function* () {
      yield Uint8Array.from([1, 2]);
    })(),
  );
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  vi.stubEnv("GALLERY_COOKIE_SECRET", SECRET);
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("AUTH_SECRET", "secret-value-for-tests-only-0123456789");
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client-id-value");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-client-secret-value");
  vi.stubEnv("AUTH_URL", origin);
  vi.stubEnv("NEXTAUTH_URL", undefined);
  vi.stubEnv("SITE_URL", "https://site.test");
  vi.mocked(getServerSession).mockResolvedValue({
    user: { email: "owner@example.com", name: "Pat" },
    expires: "2027-01-05T00:00:00.000Z",
  });
  await setup();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const ctx = (token = TOKEN) => ({ params: Promise.resolve({ token }) });
const clientRequest = (body?: unknown, withCookie = true, method = "POST") =>
  new Request("https://site.test/api/gallery/x/download", {
    method,
    headers: {
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(withCookie ? { cookie: cookie() } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const download = (body: unknown, withCookie = true, token = TOKEN) =>
  downloadRoute.POST(clientRequest(body, withCookie), ctx(token));
const downloadAll = (withCookie = true, token = TOKEN) =>
  zipRoute.POST(clientRequest(undefined, withCookie), ctx(token));

const adminRequest = (method = "POST"): Request =>
  new Request(`${origin}/api/admin/bookings/b1/delivery/x`, {
    method,
    headers: { "content-type": "application/json", origin },
  });
const forBooking = (id = "b1") => ({ params: Promise.resolve({ id }) });

describe("client download routes", () => {
  it("F-20 AC-005 answers a short-lived link in JSON for a delivered photo and for the zip", async () => {
    const one = await download({ photoId: "p1" });
    expect(one.status).toBe(200);
    expect((await one.json()).url).toContain("permissions=r");
    const all = await downloadAll();
    expect(all.status).toBe(200);
    expect((await all.json()).url).toContain("permissions=r");
  });

  it("F-20 AC-005 answers 400 for a bad body and 404 for a photo that is not delivered", async () => {
    for (const body of [{}, { photoId: 1 }, { photoId: "" }, null])
      expect((await download(body)).status).toBe(400);
    expect((await download({ photoId: "nope" })).status).toBe(404);
  });

  it("F-20 AC-006 refuses a missing cookie with 403 and an unknown link with 404", async () => {
    expect((await download({ photoId: "p1" }, false)).status).toBe(403);
    expect((await downloadAll(false)).status).toBe(403);
    expect((await download({ photoId: "p1" }, true, "nope")).status).toBe(404);
    expect((await downloadAll(true, "nope")).status).toBe(404);
  });

  it("F-20 AC-007 refuses an unpaid order with 409", async () => {
    await setup(order("awaiting_payment"));
    const one = await download({ photoId: "p1" });
    expect(one.status).toBe(409);
    expect(await one.json()).toEqual({ error: "not_paid" });
    expect((await downloadAll()).status).toBe(409);
  });

  it("F-20 AC-021 answers 410 once the gallery has closed", async () => {
    vi.setSystemTime(new Date("2027-03-01T10:00:00.000Z"));
    const one = await download({ photoId: "p1" });
    expect(one.status).toBe(410);
    expect(await one.json()).toEqual({ error: "closed" });
    expect((await downloadAll()).status).toBe(410);
  });

  it("F-20 AC-021 answers 503 when the zip is not ready", async () => {
    await setup(order("paid", { zipState: "preparing" }));
    const answer = await downloadAll();
    expect(answer.status).toBe(503);
    expect(await answer.json()).toEqual({ error: "unavailable" });
  });

  it("F-20 AC-009 answers 404 photo_missing for a missing original, distinct from a 503 failure", async () => {
    fakes.store = createMemoryDeliveryStore();
    const missing = await download({ photoId: "p1" });
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "photo_missing" });
  });

  it("F-20 AC-044 carries no-store and noindex and shows no id or name in an error", async () => {
    for (const answer of [
      await download({ photoId: "p1" }),
      await download({ photoId: "secret-id" }, false),
      await downloadAll(true, "nope"),
    ]) {
      expect(answer.headers.get("Cache-Control")).toContain("no-");
      expect(answer.headers.get("X-Robots-Tag")).toContain("noindex");
    }
    const refused = await download({ photoId: "secret-id" }, false);
    expect(JSON.stringify(await refused.json())).not.toContain("secret-id");
  });

  it("F-20 AC-005 takes only POST", async () => {
    expect((await downloadRoute.GET()).status).toBe(405);
    expect((await zipRoute.GET()).status).toBe(405);
  });
});

describe("admin delivery routes", () => {
  it("F-20 AC-044 turns away both routes without the admin session", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);
    expect((await rebuildRoute.POST(adminRequest(), forBooking())).status).toBe(
      401,
    );
    expect((await resendRoute.POST(adminRequest(), forBooking())).status).toBe(
      401,
    );
  });

  it("F-20 AC-023 builds a failed zip again and queues one message", async () => {
    await setup(order("paid", { zipState: "failed", zipReason: "missing" }));
    const answer = await rebuildRoute.POST(adminRequest(), forBooking());
    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ status: "queued" });
    expect(fakes.queue?.messages).toHaveLength(1);
  });

  it("F-20 AC-023 answers 409 for a zip that is not failed or an unpaid order", async () => {
    const ready = await rebuildRoute.POST(adminRequest(), forBooking());
    expect(ready.status).toBe(409);
    expect(await ready.json()).toEqual({ error: "not_failed" });
    await setup(order("awaiting_payment"));
    const unpaid = await rebuildRoute.POST(adminRequest(), forBooking());
    expect(unpaid.status).toBe(409);
    expect(await unpaid.json()).toEqual({ error: "not_paid" });
  });

  it("F-20 AC-029 sends the delivery email again", async () => {
    const answer = await resendRoute.POST(adminRequest(), forBooking());
    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ status: "sent" });
  });

  it("F-20 AC-029 answers 409 for an unpaid order and 503 when email is not set up", async () => {
    fakes.emailOk = false;
    const unset = await resendRoute.POST(adminRequest(), forBooking());
    expect(unset.status).toBe(503);
    expect(await unset.json()).toEqual({ error: "not_configured" });
    await setup(order("awaiting_payment"));
    const unpaid = await resendRoute.POST(adminRequest(), forBooking());
    expect(unpaid.status).toBe(409);
  });

  it("F-20 AC-023 takes only POST", async () => {
    expect(
      (await rebuildRoute.GET(adminRequest("GET"), forBooking())).status,
    ).toBe(405);
    expect(
      (await resendRoute.GET(adminRequest("GET"), forBooking())).status,
    ).toBe(405);
  });
});
