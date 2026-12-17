// @vitest-environment node
import {
  DEFAULT_PRICING_SETTINGS,
  PRICING_SETTINGS_ID,
  STUDIO,
  STUDIO_SETTINGS_ID,
  type BookingDocument,
  type PhotoDocument,
} from "@wcs/core";
import { createMemoryRepositories, type Repositories } from "@wcs/server";
import { getServerSession } from "next-auth/next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as passwordRoute from "../app/api/admin/bookings/[id]/gallery/password/route";
import * as publishRoute from "../app/api/admin/bookings/[id]/gallery/publish/route";
import * as resendRoute from "../app/api/admin/bookings/[id]/gallery/resend/route";
import { galleryGuard } from "../app/api/gallery-endpoint";
import { setContentRepositories } from "../site/content";

// The admin gallery routes (F-18 AC-001, AC-002, AC-005, AC-040, AC-044): over in-memory
// repositories, a faked session and a fixed clock. No email templates are stored, so a send
// fails and the gallery records the failed status, which the routes still answer 200.

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));

const origin = "https://wildcaninestudios.com";
const now = new Date("2026-12-12T10:00:00.000Z");
const at = now.toISOString();
let repositories: Repositories;

const booking = (status: BookingDocument["status"]): BookingDocument =>
  ({
    id: "b1",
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

const photo: PhotoDocument = {
  id: "p1",
  type: "photo",
  bookingId: "b1",
  fileName: "dog.jpg",
  sizeBytes: 3,
  contentType: "image/jpeg",
  state: "ready",
  uploadedAt: at,
  updatedAt: at,
  version: 1,
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("AUTH_SECRET", "secret-value-for-tests-only-0123456789");
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client-id-value");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-client-secret-value");
  vi.stubEnv("AUTH_URL", origin);
  vi.stubEnv("NEXTAUTH_URL", undefined);
  vi.stubEnv("GALLERY_COOKIE_SECRET", "test-link-secret");
  vi.stubEnv("SITE_URL", "https://site.test");
  vi.mocked(getServerSession).mockResolvedValue({
    user: { email: "owner@example.com", name: "Pat" },
    expires: "2027-01-05T00:00:00.000Z",
  });
  repositories = createMemoryRepositories();
  await repositories.pricingSettings.put({
    ...DEFAULT_PRICING_SETTINGS,
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    updatedAt: at,
  });
  await repositories.studioSettings.put({
    ...STUDIO,
    id: STUDIO_SETTINGS_ID,
    type: "studioSettings",
    siteUrl: "https://site.test",
    updatedAt: at,
  } as never);
  setContentRepositories(repositories);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const send = (method = "POST", body?: unknown): Request =>
  new Request(`${origin}/api/admin/bookings/b1/gallery/x`, {
    method,
    headers: { "content-type": "application/json", origin },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const forBooking = (id = "b1") => ({ params: Promise.resolve({ id }) });

const publish = async () => {
  await repositories.bookings.put(booking("in_editing"));
  await repositories.photos.put(photo, null);
  return publishRoute.POST(send(), forBooking());
};

describe("admin gallery routes", () => {
  it("F-18 AC-005 turns away every route without the admin session", async () => {
    await repositories.bookings.put(booking("in_editing"));
    vi.mocked(getServerSession).mockResolvedValue(null);
    for (const route of [publishRoute, passwordRoute, resendRoute]) {
      expect((await route.POST(send(), forBooking())).status).toBe(401);
    }
    expect(await repositories.galleries.getByBooking("b1")).toMatchObject({
      ok: true,
      value: null,
    });
  });

  it("F-18 AC-001 publishes: the answer holds the link and the one-time password, not a hash", async () => {
    const answer = await publish();
    expect(answer.status).toBe(200);
    expect(answer.headers.get("Cache-Control")).toBe("no-store");
    const body = (await answer.json()) as Record<string, unknown>;
    expect(body["link"]).toMatch(/^https:\/\/site\.test\/gallery\/.+/);
    expect(typeof body["password"]).toBe("string");
    expect(JSON.stringify(body)).not.toContain("Hash");
    const stored = await repositories.bookings.get("b1");
    expect(stored).toMatchObject({
      ok: true,
      value: { status: "gallery_open" },
    });
  });

  it("F-18 AC-002 answers 409 for a second publish and 404 for an unknown booking", async () => {
    await publish();
    const again = await publishRoute.POST(send(), forBooking());
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: "already_published" });
    const unknown = await publishRoute.POST(send(), forBooking("nope"));
    expect(unknown.status).toBe(404);
  });

  it("F-18 AC-002 answers 409 with the block when the session is not ready to publish", async () => {
    await repositories.bookings.put(booking("in_editing"));
    const answer = await publishRoute.POST(send(), forBooking());
    expect(answer.status).toBe(409);
    expect(await answer.json()).toMatchObject({ error: "not_publishable" });
  });

  it("F-18 AC-002 answers 503 when the link secret is not set", async () => {
    vi.stubEnv("GALLERY_COOKIE_SECRET", "");
    await repositories.bookings.put(booking("in_editing"));
    const answer = await publishRoute.POST(send(), forBooking());
    expect(answer.status).toBe(503);
    expect(await answer.json()).toEqual({ error: "not_configured" });
  });

  it("F-18 AC-040 changes the password, returns it once and clears the link's wrong tries", async () => {
    const first = (await (await publish()).json()) as { link: string };
    const token = first.link.split("/gallery/")[1] ?? "";
    for (let i = 0; i < 3; i += 1) galleryGuard().recordWrong(token, "1.2.3.4");
    const before = galleryGuard().triesLeft(token);
    const answer = await passwordRoute.POST(send(), forBooking());
    expect(answer.status).toBe(200);
    const body = (await answer.json()) as { password: string };
    expect(typeof body.password).toBe("string");
    expect(galleryGuard().triesLeft(token)).toBeGreaterThan(before);
    const stored = await repositories.galleries.getByBooking("b1");
    expect(stored).toMatchObject({ ok: true, value: { passwordVersion: 2 } });
  });

  it("F-18 AC-040 answers 409 not_published for a booking with no gallery", async () => {
    await repositories.bookings.put(booking("confirmed"));
    const answer = await passwordRoute.POST(send(), forBooking());
    expect(answer.status).toBe(409);
    expect(await answer.json()).toEqual({ error: "not_published" });
  });

  it("F-18 AC-044 resends the link without a password and records the history", async () => {
    await publish();
    const answer = await resendRoute.POST(send("POST"), forBooking());
    expect(answer.status).toBe(200);
    expect(await answer.json()).not.toHaveProperty("password");
    const stored = await repositories.galleries.getByBooking("b1");
    const kinds =
      stored.ok && stored.value ? stored.value.history.map((h) => h.kind) : [];
    expect(kinds).toContain("link_resent");
  });

  it("F-18 AC-044 resends the link when the request has no content type and an empty stream", async () => {
    await publish();
    const request = new Request(
      `${origin}/api/admin/bookings/b1/gallery/resend`,
      {
        method: "POST",
        headers: { origin },
        body: new ReadableStream({ start: (c) => c.close() }),
        // @ts-expect-error -- Node's fetch needs `duplex` for a stream body; the DOM types lack it.
        duplex: "half",
      },
    );
    const answer = await resendRoute.POST(request, forBooking());
    expect(answer.status).toBe(200);
  });

  it("F-18 AC-044 sends again after a failure: the password must be the held one", async () => {
    const first = (await (await publish()).json()) as { password: string };
    const wrong = await resendRoute.POST(
      send("POST", { afterFailure: true, password: "WRONGPW1" }),
      forBooking(),
    );
    expect(wrong.status).toBe(409);
    expect(await wrong.json()).toEqual({ error: "password_not_held" });
    const right = await resendRoute.POST(
      send("POST", { afterFailure: true, password: first.password }),
      forBooking(),
    );
    expect(right.status).toBe(200);
  });

  it("F-18 AC-044 refuses a body of the wrong shape with 400", async () => {
    await publish();
    const answer = await resendRoute.POST(
      send("POST", { afterFailure: "yes" }),
      forBooking(),
    );
    expect(answer.status).toBe(400);
    expect(await answer.json()).toEqual({ error: "invalid_input" });
  });

  it("F-18 AC-005 answers 405 to other methods after the guard", async () => {
    expect((await publishRoute.GET(send("GET"), forBooking())).status).toBe(
      405,
    );
  });
});
