// @vitest-environment node
import {
  DEFAULT_PRICING_SETTINGS,
  PRICING_SETTINGS_ID,
  type BookingDocument,
  type GalleryDocument,
} from "@wcs/core";
import {
  createFakePaymentGateway,
  createMemoryRepositories,
  createUnconfiguredGateway,
  deriveLinkToken,
  hashSecret,
  type PaymentGateway,
} from "@wcs/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as restoreRoute from "../app/api/gallery/[token]/restore/route";
import { setContentRepositories } from "../site/content";

// The restore route (F-21 AC-012, AC-014, AC-015, AC-016): over in-memory repositories, the
// fake gateway and a fixed clock.

const gateway = vi.hoisted(() => ({
  current: undefined as PaymentGateway | undefined,
}));
vi.mock("@wcs/server", async (original) => ({
  ...(await original<typeof import("@wcs/server")>()),
  paymentGatewayFromEnv: () => gateway.current,
}));

const now = new Date("2026-12-20T10:00:00.000Z");
const at = "2026-12-14T10:00:00.000Z";
const TOKEN = deriveLinkToken("b1", "test-link-secret");

const booking = (status: BookingDocument["status"]) =>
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

const gallery = (over: Partial<GalleryDocument> = {}): GalleryDocument => ({
  id: "gallery-b1",
  type: "gallery",
  bookingId: "b1",
  linkTokenHash: hashSecret(TOKEN),
  passwordHash: "x",
  passwordVersion: 1,
  publishedAt: at,
  closesAt: "2026-12-19T10:00:00.000Z",
  deleteAfter: "2027-12-14T05:59:59.000Z",
  email: { state: "sent", sentAt: at },
  history: [],
  updatedAt: at,
  version: 1,
  ...over,
});

async function setup(
  status: BookingDocument["status"] = "closed",
  over: Partial<GalleryDocument> = {},
) {
  const repositories = createMemoryRepositories();
  setContentRepositories(repositories);
  await repositories.bookings.put(booking(status));
  await repositories.galleries.put(gallery(over), null);
  await repositories.pricingSettings.put({
    ...DEFAULT_PRICING_SETTINGS,
    id: PRICING_SETTINGS_ID,
    type: "pricingSettings",
    updatedAt: at,
  });
}

const ctx = (token = TOKEN) => ({ params: Promise.resolve({ token }) });
const post = (token = TOKEN) =>
  restoreRoute.POST(
    new Request("https://site.test/api/gallery/x/restore", { method: "POST" }),
    ctx(token),
  );

let fake: ReturnType<typeof createFakePaymentGateway>;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  fake = createFakePaymentGateway();
  gateway.current = fake;
  await setup();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("restore route", () => {
  it("F-21 AC-014 answers the Checkout address for the fee of the setting", async () => {
    const answer = await post();
    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ url: expect.any(String) });
    expect(fake.restoringCheckouts).toHaveLength(1);
    expect(fake.restoringCheckouts[0]?.request.amountCents).toBe(
      DEFAULT_PRICING_SETTINGS.restoringFeeCents,
    );
  });

  it("F-21 AC-014 ignores any body: the fee is never read from the request", async () => {
    await restoreRoute.POST(
      new Request("https://site.test/api/gallery/x/restore", {
        method: "POST",
        body: JSON.stringify({ amountCents: 1 }),
      }),
      ctx(),
    );
    expect(fake.restoringCheckouts[0]?.request.amountCents).toBe(
      DEFAULT_PRICING_SETTINGS.restoringFeeCents,
    );
  });

  it("F-21 AC-012 answers 404 not_found for an unknown link, with no Stripe call", async () => {
    const answer = await post("nope");
    expect(answer.status).toBe(404);
    expect(await answer.json()).toEqual({ error: "not_found" });
    expect(fake.restoringCheckouts).toHaveLength(0);
  });

  it("F-21 AC-015 answers 409 for an open, expired or purged gallery, with no Stripe call", async () => {
    await setup("gallery_open", { closesAt: "2027-01-19T10:00:00.000Z" });
    expect((await post()).status).toBe(409);
    await setup("expired");
    expect((await post()).status).toBe(409);
    await setup("closed", { deleteAfter: "2026-12-19T12:00:00.000Z" });
    const answer = await post();
    expect(answer.status).toBe(409);
    expect(await answer.json()).toEqual({ error: "not_available" });
    expect(fake.restoringCheckouts).toHaveLength(0);
  });

  it("F-21 AC-015 answers 503 not_configured when payments are not set up", async () => {
    gateway.current = createUnconfiguredGateway();
    const answer = await post();
    expect(answer.status).toBe(503);
    expect(await answer.json()).toEqual({ error: "not_configured" });
  });

  it("F-21 AC-016 a second Pay voids the earlier open session", async () => {
    await post();
    await post();
    expect(fake.restoringCheckouts).toHaveLength(2);
    expect(fake.expired).toHaveLength(1);
  });

  it("F-21 AC-012 carries no-store and noindex and takes only POST", async () => {
    const answer = await post("nope");
    expect(answer.headers.get("Cache-Control")).toContain("no-");
    expect(answer.headers.get("X-Robots-Tag")).toContain("noindex");
    const get = await restoreRoute.GET();
    expect(get.status).toBe(405);
    expect(get.headers.get("Allow")).toBe("POST");
  });
});
