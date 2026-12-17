// @vitest-environment node
import {
  DEFAULT_PRICING_SETTINGS,
  PRICING_SETTINGS_ID,
  normalisePassword,
  type BookingDocument,
  type GalleryDocument,
  type PhotoDocument,
} from "@wcs/core";
import {
  createMemoryOriginalStore,
  createMemoryPreviewStore,
  createMemoryRepositories,
  deriveLinkToken,
  hashSecret,
  type MemoryPreviewStore,
  type Repositories,
} from "@wcs/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setPhotoStores } from "../app/api/admin/photo-endpoint";
import * as openRoute from "../app/api/gallery/[token]/open/route";
import { galleryGuard } from "../app/api/gallery-endpoint";
import * as previewRoute from "../app/[locale]/gallery/[token]/photos/[photoId]/preview/route";
import { setContentRepositories } from "../site/content";

// The client gallery routes (F-18 AC-011, AC-012, AC-013, AC-015, AC-023, AC-029): over
// in-memory repositories and stores, with a fixed clock.

const now = new Date("2026-12-20T10:00:00.000Z");
const at = "2026-12-14T10:00:00.000Z";
const SECRET = "test-link-secret";
const TOKEN = deriveLinkToken("b1", SECRET);
const PASSWORD = "ABCD2345";
let repositories: Repositories;
let previews: MemoryPreviewStore;

const booking = {
  id: "b1",
  type: "booking",
  status: "gallery_open",
  language: "en",
  client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
  pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
  preferredTimes: [],
  reschedules: [],
  createdAt: at,
  updatedAt: at,
} as unknown as BookingDocument;

const gallery = (over: Partial<GalleryDocument> = {}): GalleryDocument => ({
  id: "gallery-b1",
  type: "gallery",
  bookingId: "b1",
  linkTokenHash: hashSecret(TOKEN),
  passwordHash: hashSecret(normalisePassword(PASSWORD), new Uint8Array(16)),
  passwordVersion: 1,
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
  over: Partial<PhotoDocument> = {},
): PhotoDocument => ({
  id,
  type: "photo",
  bookingId: "b1",
  fileName: "dog.jpg",
  sizeBytes: 3,
  contentType: "image/jpeg",
  state: "ready",
  uploadedAt: at,
  updatedAt: at,
  version: 1,
  ...over,
});

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  vi.stubEnv("GALLERY_COOKIE_SECRET", SECRET);
  repositories = createMemoryRepositories();
  previews = createMemoryPreviewStore();
  setContentRepositories(repositories);
  setPhotoStores({
    originals: createMemoryOriginalStore(),
    previews,
    queue: { send: async () => ({ ok: true, value: undefined }) } as never,
  });
  await repositories.bookings.put(booking);
  await repositories.pricingSettings.put({
    ...DEFAULT_PRICING_SETTINGS,
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    updatedAt: "2026-12-14T10:00:00.000Z",
  });
  await repositories.galleries.put(gallery(), null);
  await repositories.photos.put(photo("p1"), null);
  await repositories.photos.put(photo("p2", { state: "processing" }), null);
  await previews.put("b1/p1.jpg", new Uint8Array([1, 2, 3]));
  await previews.put("b1/p2.jpg", new Uint8Array([4]));
  for (const t of [TOKEN, "other"]) galleryGuard().clearLink(t);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const open = (token: string, body: unknown = { password: PASSWORD }) =>
  openRoute.POST(
    new Request("https://site.test/api/gallery/x/open", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ token }) },
  );

const preview = (token: string, photoId: string, cookie?: string) =>
  previewRoute.GET(
    new Request("https://site.test/gallery/x/photos/y/preview", {
      headers: cookie === undefined ? {} : { cookie },
    }),
    { params: Promise.resolve({ token, photoId }) },
  );

const unlockCookie = async (): Promise<string> => {
  const answer = await open(TOKEN);
  return (answer.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
};

describe("gallery open route", () => {
  it("F-18 AC-012 opens with the right password and sets the cookie of AC-015", async () => {
    const answer = await open(TOKEN);
    expect(answer.status).toBe(200);
    const cookie = answer.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^wcs_gallery=/);
    for (const part of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/gallery"])
      expect(cookie).toContain(part);
    expect(cookie).not.toContain(PASSWORD);
  });

  it("F-18 AC-015 AC-018 sets the cookie on the gallery path of each language and on the gallery API and nowhere else", async () => {
    const cookies = (await open(TOKEN)).headers.getSetCookie();
    expect(cookies.map((line) => /Path=([^;]+)/.exec(line)?.[1])).toEqual([
      "/gallery",
      "/es/gallery",
      "/api/gallery",
    ]);
  });

  it("F-18 AC-011 carries no-store and noindex on every answer", async () => {
    for (const answer of [
      await open(TOKEN),
      await open("other"),
      await preview(TOKEN, "p1"),
    ]) {
      expect(answer.headers.get("Cache-Control")).toContain("no-");
      expect(answer.headers.get("X-Robots-Tag")).toContain("noindex");
    }
  });

  it("F-18 AC-013 answers a wrong password with the tries left and no cookie", async () => {
    const answer = await open(TOKEN, { password: "WRONG123" });
    expect(answer.status).toBe(401);
    expect(answer.headers.get("set-cookie")).toBeNull();
    expect(await answer.json()).toEqual({
      error: "wrong_password",
      triesLeft: 4,
    });
  });

  it("F-18 AC-013 answers an unknown link like a wrong password", async () => {
    const wrong = await open(TOKEN, { password: "WRONG123" });
    const unknown = await open("other", { password: "WRONG123" });
    expect(unknown.status).toBe(wrong.status);
    expect(await unknown.json()).toEqual(await wrong.json());
  });

  it("F-18 AC-023 refuses with 429 and a wait after too many wrong tries", async () => {
    let answer = await open(TOKEN, { password: "WRONG123" });
    for (let i = 0; i < 10 && answer.status !== 429; i += 1)
      answer = await open(TOKEN, { password: "WRONG123" });
    expect(answer.status).toBe(429);
    const body = (await answer.json()) as { retryAfterSeconds: number };
    expect(body.retryAfterSeconds).toBeGreaterThan(0);
    expect(answer.headers.get("Retry-After")).toBe(
      String(body.retryAfterSeconds),
    );
    expect((await open(TOKEN)).headers.get("set-cookie")).toBeNull();
  });

  it("F-18 AC-016 answers the closed notice and no cookie once the gallery is closed", async () => {
    await repositories.galleries.put(
      gallery({ closesAt: "2026-12-19T00:00:00.000Z", version: 2 }),
      1,
    );
    const answer = await open(TOKEN);
    expect(answer.status).toBe(410);
    expect(answer.headers.get("set-cookie")).toBeNull();
    expect(await answer.json()).toMatchObject({
      error: "closed",
      language: "en",
    });
  });

  it("F-18 AC-012 refuses a body without a password and a wrong method", async () => {
    expect((await open(TOKEN, {})).status).toBe(400);
    expect((await openRoute.GET()).status).toBe(405);
  });
});

describe("gallery preview route", () => {
  it("F-18 AC-029 serves a ready preview to the cookie holder, privately cached", async () => {
    const answer = await preview(TOKEN, "p1", await unlockCookie());
    expect(answer.status).toBe(200);
    expect(answer.headers.get("Content-Type")).toBe("image/jpeg");
    expect(answer.headers.get("Cache-Control")).toBe("private, max-age=300");
    expect([...new Uint8Array(await answer.arrayBuffer())]).toEqual([1, 2, 3]);
  });

  it("F-18 AC-011 answers the same 404 for every failure", async () => {
    const cookie = await unlockCookie();
    const failures = [
      await preview(TOKEN, "p1"),
      await preview(TOKEN, "p1", "wcs_gallery=forged.value"),
      await preview("other", "p1", cookie),
      await preview(TOKEN, "p2", cookie),
      await preview(TOKEN, "missing", cookie),
      await preview(TOKEN, "../b1", cookie),
    ];
    for (const answer of failures) {
      expect(answer.status).toBe(404);
      expect(await answer.json()).toEqual({ error: "not_found" });
    }
  });

  it("F-18 AC-011 answers 503, not a 404, when the link secret is missing", async () => {
    const cookie = await unlockCookie();
    vi.stubEnv("GALLERY_COOKIE_SECRET", "");
    expect((await preview(TOKEN, "p1", cookie)).status).toBe(503);
  });

  it("F-18 AC-015 stops serving after the password changed", async () => {
    const cookie = await unlockCookie();
    await repositories.galleries.put(
      gallery({ passwordVersion: 2, version: 2 }),
      1,
    );
    expect((await preview(TOKEN, "p1", cookie)).status).toBe(404);
  });

  it("F-18 AC-011 never serves a preview of a closed gallery", async () => {
    const cookie = await unlockCookie();
    await repositories.galleries.put(
      gallery({ closesAt: "2026-12-19T00:00:00.000Z", version: 2 }),
      1,
    );
    expect((await preview(TOKEN, "p1", cookie)).status).toBe(404);
  });
});
