// @vitest-environment node
import { readFileSync } from "node:fs";
import {
  REVIEW_MAX_SUBMITS,
  reviewDocumentId,
  type BookingDocument,
  type GalleryDocument,
  type ReviewDocument,
} from "@wcs/core";
import {
  createMemoryRepositories,
  hashReviewToken,
  signFormOpened,
  type Repositories,
} from "@wcs/server";
import { getServerSession } from "next-auth/next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as resendRoute from "../app/api/admin/bookings/[id]/review-invitation/resend/route";
import * as publishRoute from "../app/api/admin/reviews/[id]/publish/route";
import * as removeRoute from "../app/api/admin/reviews/[id]/remove/route";
import * as submitRoute from "../app/api/review/[token]/route";
import { setContentRepositories } from "../site/content";

// The review routes (F-22 AC-018, AC-020, AC-024): over in-memory repositories, a faked
// session and a fixed clock.

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("../app/api/book/book-endpoint", async (original) => ({
  ...(await original<typeof import("../app/api/book/book-endpoint")>()),
  emailService: () => ({ sendEmail: async () => ({ ok: true }) }),
}));
vi.mock("../site/revalidate", () => ({ revalidateContent: vi.fn() }));

const origin = "https://wildcaninestudios.com";
const now = new Date("2026-12-20T10:00:00.000Z");
const opened = new Date("2026-12-20T09:59:00.000Z");
const at = now.toISOString();
const SECRET = "test-link-secret";
const TOKEN = "good-token-0123456789-abcdefghijklmnop";
let repositories: Repositories;

const booking = {
  id: "b1",
  type: "booking",
  status: "delivered",
  language: "en",
  client: { name: "Ann Lee", email: "ann@x.com", phone: "1" },
  pets: [],
  createdAt: at,
  updatedAt: at,
} as unknown as BookingDocument;

const gallery = {
  id: "gallery-b1",
  type: "gallery",
  bookingId: "b1",
  publishedAt: "2026-12-01T10:00:00.000Z",
  closesAt: "2027-02-12T18:00:00.000Z",
  deleteAfter: "2028-01-01T00:00:00.000Z",
  version: 1,
} as unknown as GalleryDocument;

const review = (status: ReviewDocument["status"] = "invited") =>
  ({
    id: reviewDocumentId("b1"),
    type: "review",
    bookingId: "b1",
    language: "en",
    invitationTokenHash: hashReviewToken(TOKEN),
    invitation: {},
    status,
    ...(status === "invited"
      ? {}
      : {
          submission: {
            shownName: "Ann L.",
            rating: 5,
            text: "A lovely session",
            disclosures: {
              receivedDiscountOrGift: false,
              connectedToBusiness: false,
            },
            language: "en" as const,
            submittedAt: at,
          },
        }),
    createdAt: at,
    updatedAt: at,
    version: 0,
  }) as ReviewDocument;

async function setup(stored: ReviewDocument | null = review()) {
  repositories = createMemoryRepositories();
  setContentRepositories(repositories);
  await repositories.bookings.put(booking);
  await repositories.galleries.put(gallery, null);
  if (stored !== null) await repositories.reviews.put(stored, null);
}

beforeEach(async () => {
  // The guard lives on globalThis (one per process); each test starts with a fresh one.
  Reflect.deleteProperty(globalThis, Symbol.for("wcs.review.submitGuard"));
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

const form = (over: Record<string, unknown> = {}) => ({
  rating: 5,
  text: "A lovely session",
  shownName: "Ann L.",
  disclosures: { receivedDiscountOrGift: false, connectedToBusiness: false },
  language: "en",
  adultConfirmed: true,
  formOpened: signFormOpened(opened, SECRET),
  website: "",
  ...over,
});
const submit = (
  body: unknown,
  token = TOKEN,
  address = "203.0.113.5",
  type = "application/json",
) =>
  submitRoute.POST(
    new Request("https://site.test/api/review/x", {
      method: "POST",
      headers: { "content-type": type, "x-forwarded-for": address },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ token }) },
  );

const adminRequest = (body?: unknown): Request =>
  new Request(`${origin}/api/admin/x`, {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify(body ?? {}),
  });
const forId = (id: string) => ({ params: Promise.resolve({ id }) });
const reviewId = reviewDocumentId("b1");

describe("public review route", () => {
  it("F-22 AC-018 stores a review and answers 200 received", async () => {
    const answer = await submit(form());
    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ status: "received" });
    expect((await repositories.reviews.get(reviewId)).ok).toBe(true);
    const stored = await repositories.reviews.get(reviewId);
    expect(stored.ok && stored.value?.status).toBe("submitted");
  });

  it("F-22 AC-018 answers 400 with the field code only and echoes no input", async () => {
    const answer = await submit(form({ rating: 9, text: "SECRET-TEXT" }));
    expect(answer.status).toBe(400);
    const text = await answer.text();
    expect(JSON.parse(text).error).toBe("invalid");
    expect(text).not.toContain("SECRET-TEXT");
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain("Ann");
  });

  it("F-22 AC-018 answers 404 for an unknown link", async () => {
    const answer = await submit(form(), "unknown-token-0123456789-abcdefghijk");
    expect(answer.status).toBe(404);
    expect(await answer.json()).toEqual({ error: "invalid_link" });
  });

  it("F-22 AC-018 answers 409 closed when the gallery storage period is over", async () => {
    await setup(review());
    await repositories.galleries.put(
      { ...gallery, closesAt: "2026-12-10T00:00:00.000Z" },
      1,
    );
    const answer = await submit(form());
    expect(answer.status).toBe(409);
    expect(await answer.json()).toEqual({ error: "closed" });
  });

  it("F-22 AC-018 answers 429 with Retry-After after too many submits and keeps the token out", async () => {
    let last = await submit(form({ rating: 9 }), TOKEN, "198.51.100.7");
    for (let i = 0; i < REVIEW_MAX_SUBMITS; i += 1) {
      last = await submit(form({ rating: 9 }), TOKEN, "198.51.100.7");
    }
    expect(last.status).toBe(429);
    expect(Number(last.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(await last.text()).not.toContain(TOKEN);
  });

  it("F-22 AC-018 answers 415 for a body that is not JSON and 405 for GET", async () => {
    expect(
      (await submit(form(), TOKEN, "192.0.2.9", "text/plain")).status,
    ).toBe(415);
    expect((await submitRoute.GET()).status).toBe(405);
  });

  it("F-22 AC-017 answers 200 received for the honeypot and stores nothing", async () => {
    const answer = await submit(form({ website: "http://spam" }));
    expect(answer.status).toBe(200);
    const stored = await repositories.reviews.get(reviewId);
    expect(stored.ok && stored.value?.status).toBe("invited");
  });
});

describe("admin review routes", () => {
  it("F-22 AC-024 turns the routes away without the admin session", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);
    expect(
      (await publishRoute.POST(adminRequest(), forId(reviewId))).status,
    ).toBe(401);
    expect(
      (
        await removeRoute.POST(
          adminRequest({ reason: "spam" }),
          forId(reviewId),
        )
      ).status,
    ).toBe(401);
    expect((await resendRoute.POST(adminRequest(), forId("b1"))).status).toBe(
      401,
    );
  });

  it("F-22 AC-024 publishes a submitted review, and a repeat answers 200", async () => {
    await setup(review("submitted"));
    for (let i = 0; i < 2; i += 1) {
      const answer = await publishRoute.POST(adminRequest(), forId(reviewId));
      expect(answer.status).toBe(200);
      expect(await answer.json()).toEqual({ status: "published" });
    }
  });

  it("F-22 AC-024 answers 404 for an unknown review and 409 for one not yet submitted", async () => {
    expect(
      (await publishRoute.POST(adminRequest(), forId("nope"))).status,
    ).toBe(404);
    expect(
      (await publishRoute.POST(adminRequest(), forId(reviewId))).status,
    ).toBe(409);
  });

  it("F-22 AC-024 removes with a policy reason and refuses another", async () => {
    await setup(review("published"));
    const bad = await removeRoute.POST(
      adminRequest({ reason: "dislike" }),
      forId(reviewId),
    );
    expect(bad.status).toBe(400);
    const ok = await removeRoute.POST(
      adminRequest({ reason: "spam" }),
      forId(reviewId),
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ status: "removed" });
  });

  it("F-22 AC-024 takes only POST", async () => {
    expect((await publishRoute.GET(adminRequest(), forId("x"))).status).toBe(
      405,
    );
    expect((await removeRoute.GET(adminRequest(), forId("x"))).status).toBe(
      405,
    );
    expect((await resendRoute.GET(adminRequest(), forId("x"))).status).toBe(
      405,
    );
  });

  it("F-22 AC-024 resends the invitation for an invited review and answers 404 for no booking", async () => {
    const ok = await resendRoute.POST(adminRequest(), forId("b1"));
    expect(ok.status).toBe(200);
    expect((await ok.json()).status).toBe("sent");
    expect((await resendRoute.POST(adminRequest(), forId("nope"))).status).toBe(
      404,
    );
  });

  it("F-22 AC-024 refuses a resend once the review is submitted", async () => {
    await setup(review("submitted"));
    expect((await resendRoute.POST(adminRequest(), forId("b1"))).status).toBe(
      409,
    );
  });
});

describe("review routes layers", () => {
  const routeFiles = [
    "app/api/review/[token]/route.ts",
    "app/api/admin/reviews/[id]/publish/route.ts",
    "app/api/admin/reviews/[id]/remove/route.ts",
    "app/api/admin/bookings/[id]/review-invitation/resend/route.ts",
  ];
  const allowed = new Set([
    "submitReview",
    "publishReview",
    "removeReview",
    "resendReviewInvitation",
  ]);

  it("F-22 AC-020 the routes call only server read and change functions, no repository or SDK", () => {
    for (const file of routeFiles) {
      const source = readFileSync(file, "utf8");
      const imported = [
        ...source.matchAll(
          /import\s+\{([^}]*)\}\s+from\s+["']@wcs\/server["']/g,
        ),
      ].flatMap((m) => (m[1] ?? "").split(",").map((n) => n.trim()));
      expect(imported.length, file).toBeGreaterThan(0);
      for (const name of imported) expect(allowed.has(name), name).toBe(true);
      expect(source, file).not.toMatch(/@azure\//);
      expect(source, file).not.toMatch(
        /\.(reviews|bookings|galleries)\.(get|put|list|query|delete)\b/,
      );
    }
  });
});
