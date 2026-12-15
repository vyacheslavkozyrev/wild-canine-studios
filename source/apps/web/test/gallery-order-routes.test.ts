// @vitest-environment node
import {
  normalisePassword,
  type BookingDocument,
  type GalleryDocument,
  type PaymentDocument,
  type PhotoDocument,
} from "@wcs/core";
import {
  createFakePaymentGateway,
  createMemoryRepositories,
  deriveLinkToken,
  hashSecret,
  signUnlock,
  type FakePaymentGateway,
  type Repositories,
} from "@wcs/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as confirmRoute from "../app/api/gallery/[token]/confirm/route";
import * as payRoute from "../app/api/gallery/[token]/pay/route";
import * as selectionRoute from "../app/api/gallery/[token]/selection/route";
import { setContentRepositories } from "../site/content";

// The gallery order routes (F-19 AC-002, AC-005, AC-015, AC-018, AC-027, AC-044): over
// in-memory repositories, the fake gateway and a fixed clock.

const gateway = vi.hoisted(() => ({
  current: undefined as FakePaymentGateway | undefined,
}));
vi.mock("@wcs/server", async (original) => ({
  ...(await original<typeof import("@wcs/server")>()),
  paymentGatewayFromEnv: () => gateway.current,
}));

const now = new Date("2026-12-20T10:00:00.000Z");
const at = "2026-12-14T10:00:00.000Z";
const SECRET = "test-link-secret";
const TOKEN = deriveLinkToken("b1", SECRET);
let repositories: Repositories;

const booking = (priceCents: number) =>
  ({
    id: "b1",
    type: "booking",
    status: "gallery_open",
    language: "en",
    client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
    pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
    terms: {
      name: { en: "Mini", es: "Mini" },
      photoCount: 2,
      priceCents,
      extraPhotoCents: 1500,
      referralDiscountPercent: 0,
    },
    depositPaymentId: "dep1",
    preferredTimes: [],
    reschedules: [],
    createdAt: at,
    updatedAt: at,
  }) as unknown as BookingDocument;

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

const photo = (id: string): PhotoDocument => ({
  id,
  type: "photo",
  bookingId: "b1",
  fileName: `${id}.jpg`,
  sizeBytes: 10,
  contentType: "image/jpeg",
  state: "ready",
  uploadedAt: at,
  updatedAt: at,
  version: 1,
});

const deposit = (amountCents: number): PaymentDocument => ({
  id: "dep1",
  type: "payment",
  bookingId: "b1",
  kind: "deposit",
  stripeEventIds: ["evt_dep"],
  amountCents,
  status: "succeeded",
  at,
  createdAt: at,
  updatedAt: at,
});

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

async function setup(priceCents = 10000, depositCents = 2000) {
  repositories = createMemoryRepositories();
  setContentRepositories(repositories);
  await repositories.bookings.put(booking(priceCents));
  await repositories.galleries.put(gallery, null);
  await repositories.payments.put(deposit(depositCents));
  for (const id of ["p1", "p2", "p3"])
    await repositories.photos.put(photo(id), null);
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  vi.stubEnv("GALLERY_COOKIE_SECRET", SECRET);
  gateway.current = createFakePaymentGateway();
  await setup();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const ctx = (token = TOKEN) => ({ params: Promise.resolve({ token }) });
const request = (method: string, body?: unknown, withCookie = true) =>
  new Request("https://site.test/api/gallery/x/y", {
    method,
    headers: {
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(withCookie ? { cookie: cookie() } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const put = (body: unknown, withCookie = true, token = TOKEN) =>
  selectionRoute.PUT(request("PUT", body, withCookie), ctx(token));
const select = (photoId: string, selected = true) => put({ photoId, selected });

describe("gallery selection route", () => {
  it("F-19 AC-002 saves a tick and reads it back", async () => {
    const saved = await select("p1");
    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({
      photoIds: ["p1"],
      status: "selecting",
    });
    const read = await selectionRoute.GET(request("GET"), ctx());
    expect(await read.json()).toMatchObject({ photoIds: ["p1"] });
    expect((await (await select("p1", false)).json()).photoIds).toEqual([]);
  });

  it("F-19 AC-027 refuses a missing cookie with 403 and an unknown link with 404", async () => {
    expect((await put({ photoId: "p1", selected: true }, false)).status).toBe(
      403,
    );
    expect(
      (await put({ photoId: "p1", selected: true }, true, "nope")).status,
    ).toBe(404);
    expect(
      (await selectionRoute.GET(request("GET", undefined, false), ctx()))
        .status,
    ).toBe(403);
  });

  it("F-19 AC-005 answers 400 for a bad body and 404 for a foreign photo", async () => {
    for (const body of [
      {},
      { photoId: 1, selected: true },
      { photoId: "p1", selected: "yes" },
      { photoId: "", selected: true },
      null,
    ])
      expect((await put(body)).status).toBe(400);
    expect((await select("nope")).status).toBe(404);
  });

  it("F-19 AC-027 carries no-store and noindex on every answer", async () => {
    for (const answer of [await select("p1"), await select("nope")]) {
      expect(answer.headers.get("Cache-Control")).toContain("no-");
      expect(answer.headers.get("X-Robots-Tag")).toContain("noindex");
    }
  });

  it("F-19 AC-027 answers 405 for other methods", async () => {
    const answer = await selectionRoute.POST();
    expect(answer.status).toBe(405);
    expect(answer.headers.get("Allow")).toBe("GET, PUT");
  });
});

describe("gallery pay route", () => {
  it("F-19 AC-015 answers the Checkout address for the balance", async () => {
    await select("p1");
    await select("p2");
    const answer = await payRoute.POST(request("POST"), ctx());
    expect(answer.status).toBe(200);
    expect(await answer.json()).toMatchObject({
      url: expect.stringContaining("checkout.fake.test"),
    });
    expect(gateway.current?.balanceCheckouts[0]?.request.amountCents).toBe(
      8000,
    );
  });

  it("F-19 AC-018 answers 409 for a short selection and a balance of zero", async () => {
    await select("p1");
    const short = await payRoute.POST(request("POST"), ctx());
    expect(short.status).toBe(409);
    expect(await short.json()).toEqual({
      error: "selection_short",
      missing: 1,
    });
    await setup(2000, 2000);
    await select("p1");
    await select("p2");
    const zero = await payRoute.POST(request("POST"), ctx());
    expect(zero.status).toBe(409);
    expect(await zero.json()).toEqual({ error: "confirm_required" });
  });

  it("F-19 AC-027 answers 403, 404 and 503", async () => {
    expect(
      (await payRoute.POST(request("POST", undefined, false), ctx())).status,
    ).toBe(403);
    expect((await payRoute.POST(request("POST"), ctx("nope"))).status).toBe(
      404,
    );
    await select("p1");
    await select("p2");
    gateway.current?.failWith("unreachable");
    const failed = await payRoute.POST(request("POST"), ctx());
    expect(failed.status).toBe(503);
    expect(await failed.json()).toEqual({ error: "payment_failed" });
  });

  it("F-19 AC-044 answers 503 when payments are not set up", async () => {
    await select("p1");
    await select("p2");
    gateway.current = { ...createFakePaymentGateway(), configured: false };
    const answer = await payRoute.POST(request("POST"), ctx());
    expect(answer.status).toBe(503);
    expect(await answer.json()).toEqual({ error: "not_configured" });
  });

  it("F-19 AC-027 answers 405 for a GET", async () => {
    expect(payRoute.GET().status).toBe(405);
  });
});

describe("gallery confirm route", () => {
  it("F-19 AC-018 confirms a selection whose balance is zero, twice", async () => {
    await setup(2000, 2000);
    await select("p1");
    await select("p2");
    for (let i = 0; i < 2; i += 1) {
      const answer = await confirmRoute.POST(request("POST"), ctx());
      expect(answer.status).toBe(200);
      expect(await answer.json()).toEqual({ status: "confirmed" });
    }
    expect((await select("p3")).status).toBe(409);
  });

  it("F-19 AC-018 refuses a balance above zero and a short selection with 409", async () => {
    await select("p1");
    expect((await confirmRoute.POST(request("POST"), ctx())).status).toBe(409);
    await select("p2");
    const answer = await confirmRoute.POST(request("POST"), ctx());
    expect(answer.status).toBe(409);
    expect(await answer.json()).toEqual({ error: "payment_required" });
  });

  it("F-19 AC-027 answers 403 without the cookie and 405 for a GET", async () => {
    expect(
      (await confirmRoute.POST(request("POST", undefined, false), ctx()))
        .status,
    ).toBe(403);
    expect(confirmRoute.GET().status).toBe(405);
  });
});
