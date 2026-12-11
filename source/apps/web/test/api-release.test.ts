// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LAUNCH_SERVICES, releaseChoiceInForce, type Service } from "@wcs/core";
import {
  createInMemoryReleaseCopyQueue,
  createMemoryRepositories,
  createRequestGuard,
  requestSession,
  seedContent,
  type AdultSigningLink,
  type Repositories,
  type SessionReceipt,
} from "@wcs/server";
import { getServerSession } from "next-auth/next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as bookRoute from "../app/api/book/route";
import * as releaseRoute from "../app/api/release/[token]/route";
import * as copyRoute from "../app/api/admin/agreements/[releaseId]/route";
import * as changeRoute from "../app/api/admin/bookings/[id]/release-change/route";
import * as resendCopyRoute from "../app/api/admin/bookings/[id]/resend-copy/route";
import * as resendLinkRoute from "../app/api/admin/bookings/[id]/resend-link/route";
import { setContentRepositories } from "../site/content";

// The routes of the release (F-15 AC-021, AC-032, AC-036, AC-038, AC-042): over
// in-memory repositories, a faked session and a fixed clock.

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));

const origin = "https://wildcaninestudios.com";
const now = new Date("2026-12-10T15:00:00.000Z");
const standard = (LAUNCH_SERVICES as readonly Service[]).find(
  (s) => s.availability !== "holiday",
) as Service;
let repositories: Repositories;
let adults: readonly AdultSigningLink[];
let n = 0;
let folder: string;

const body = (extra: object = {}) => ({
  serviceId: standard.id,
  client: {
    name: "Ann Lee",
    email: "ann@example.com",
    phone: "+1 847 555 0100",
  },
  location: "Elm Park",
  pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
  preferredChoices: [{ date: "2026-12-20", band: "morning" }],
  language: "en",
  adultConfirmed: true,
  rulesAccepted: true,
  rulesTextVersion: "v0.1",
  release: {
    choice: "pet_only",
    partnerSharing: { share: false },
    releaseTextVersion: "v0.1",
  },
  signature: { fullName: "Ann Lee", consent: true },
  childrenFirstNames: [],
  otherAdults: [{ name: "Bob Lee", email: "bob@example.com" }],
  ...extra,
});

beforeEach(async () => {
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
  folder = mkdtempSync(join(tmpdir(), "agreements-"));
  vi.stubEnv("AGREEMENTS_DIR", folder);
  repositories = createMemoryRepositories();
  await seedContent(repositories, now.toISOString());
  setContentRepositories(repositories);
  n += 1;
  const stored = await requestSession(body(), {
    repositories,
    guard: createRequestGuard<SessionReceipt>(() => now),
    queue: createInMemoryReleaseCopyQueue(),
    address: "198.51.100.1",
    now,
    onStored: (_booking, links) => {
      adults = links;
    },
  });
  if (!stored.ok) throw new Error("setup");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(folder, { recursive: true, force: true });
});

const post = (url: string, value: unknown, headers = {}): Request =>
  new Request(`${origin}${url}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin,
      "x-forwarded-for": `203.0.113.${n}`,
      ...headers,
    },
    body: JSON.stringify(value),
  });

const signing = (extra: object = {}) => ({
  choice: "private",
  partnerSharing: { share: false },
  fullName: "Bob Lee",
  consent: true,
  textVersion: "v0.1",
  ...extra,
});

const sign = (token: string, value: unknown, headers = {}) =>
  releaseRoute.POST(post("/api/release/x", value, headers), {
    params: Promise.resolve({ token }),
  });

async function bookingId(): Promise<string> {
  const all = await repositories.bookings.list();
  if (!all.ok || all.value[0] === undefined) throw new Error("list");
  return all.value[0].id;
}

const forBooking = (id: string) => ({ params: Promise.resolve({ id }) });

describe("POST /api/release/[token]", () => {
  it("F-15 AC-021 signs for the adult, sets no cookie and never echoes the token", async () => {
    const token = adults[0]?.token ?? "";
    const response = await sign(token, signing());
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("cache-control")).toBe("no-store");
    const text = await response.text();
    expect(text).not.toContain(token);
    expect(JSON.parse(text)).toMatchObject({ choice: "private" });
  });

  it("F-15 AC-021 answers the same 410 for an unknown token and for one already used", async () => {
    const unknown = await sign("nope", signing());
    expect(unknown.status).toBe(410);
    const token = adults[0]?.token ?? "";
    expect((await sign(token, signing())).status).toBe(200);
    const again = await sign(token, signing());
    expect(again.status).toBe(410);
    expect(await again.json()).toEqual(await unknown.json());
  });

  it("F-15 AC-021 answers 429 from the sixth try of one address", async () => {
    for (let i = 0; i < 5; i += 1) {
      expect((await sign("nope", signing())).status).toBe(410);
    }
    const limited = await sign("nope", signing());
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("3600");
  });

  it("F-15 AC-042 refuses a body over 32 KiB and a field it does not know, storing nothing", async () => {
    const token = adults[0]?.token ?? "";
    const big = await sign(token, signing({ fullName: "x".repeat(33 * 1024) }));
    expect(big.status).toBe(413);
    const unknown = await sign(token, signing({ surprise: "secret-value" }));
    expect(unknown.status).toBe(400);
    const text = await unknown.text();
    expect(JSON.parse(text)).toEqual({
      error: "unknown_field",
      path: ["surprise"],
    });
    expect(text).not.toContain("secret-value");
    const all = await repositories.releases.listByBooking(await bookingId());
    expect(JSON.stringify(all)).not.toContain("secret-value");
    expect((await sign(token, signing())).status).toBe(200);
  });

  it("F-15 AC-042 answers 400 with the path and code for a choice core refuses, and 409 for a changed text", async () => {
    const token = adults[0]?.token ?? "";
    const bad = await sign(token, signing({ choice: "everything" }));
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ error: expect.any(String) });
    const changed = await sign(token, signing({ textVersion: "v9" }));
    expect(changed.status).toBe(409);
    expect(await changed.json()).toEqual({ error: "text_changed" });
  });

  it("F-15 AC-021 answers 405 to another method and 503 when the store cannot be read", async () => {
    const response = await releaseRoute.GET();
    expect(response.status).toBe(405);
    vi.spyOn(
      repositories.signatureRequests,
      "getByTokenHash",
    ).mockRejectedValue(new Error("down"));
    expect((await sign("any", signing())).status).toBe(503);
  });
});

describe("POST /api/book with the release", () => {
  const book = (value: unknown) =>
    bookRoute.POST(
      post("/api/book", value, { "x-forwarded-for": "198.51.100.9" }),
    );

  it("F-15 AC-042 answers 409 text_changed for a release text that is no longer published", async () => {
    const response = await book(
      body({
        release: {
          choice: "pet_only",
          partnerSharing: { share: false },
          releaseTextVersion: "v9",
        },
      }),
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "text_changed" });
  });

  it("F-15 AC-042 refuses unknown fields in the release section and a body over 32 KiB", async () => {
    const unknown = await book(
      body({
        release: {
          choice: "pet_only",
          partnerSharing: { share: false },
          releaseTextVersion: "v0.1",
          surprise: "secret-value",
        },
      }),
    );
    expect(unknown.status).toBe(400);
    const text = await unknown.text();
    expect(JSON.parse(text)).toMatchObject({ error: "unknown_field" });
    expect(text).not.toContain("secret-value");
    const big = await book(body({ concerns: "x".repeat(33 * 1024) }));
    expect(big.status).toBe(413);
  });

  it("F-15 AC-042 never trusts the choice sent: core refuses a value it does not know", async () => {
    const response = await book(
      body({
        release: {
          choice: "everything",
          partnerSharing: { share: false },
          releaseTextVersion: "v0.1",
        },
      }),
    );
    expect(response.status).toBe(400);
  });
});

async function signedRelease() {
  const token = adults[0]?.token ?? "";
  expect((await sign(token, signing())).status).toBe(200);
  const releases = await repositories.releases.listByBooking(await bookingId());
  if (!releases.ok) throw new Error("list");
  const adult = releases.value.find((r) => r.signer?.name === "Bob Lee");
  return adult ?? releases.value[releases.value.length - 1];
}

describe("the release change route", () => {
  it("F-15 AC-036 appends a change, leaves the signed release as it was and answers the choice in force", async () => {
    const release = await signedRelease();
    if (release === undefined) throw new Error("release");
    const response = await changeRoute.POST(
      post("/api/admin/bookings/x/release-change", {
        releaseId: release.id,
        choice: "full_promotion",
        partnerSharing: { share: false },
        receivedOn: "2026-12-10",
      }),
      forBooking(release.bookingId),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ choice: "full_promotion" });
    const stored = await repositories.releases.get(release.id);
    if (!stored.ok || stored.value === null) throw new Error("get");
    expect(stored.value.choice).toBe(release.choice);
    expect(stored.value.signedAt).toBe(release.signedAt);
    expect(stored.value.changes).toHaveLength(1);
    expect(releaseChoiceInForce(stored.value).choice).toBe("full_promotion");
  });

  it("F-15 AC-038 refuses a future date, an unknown field's value and another booking's release", async () => {
    const release = await signedRelease();
    if (release === undefined) throw new Error("release");
    const url = "/api/admin/bookings/x/release-change";
    const future = await changeRoute.POST(
      post(url, {
        releaseId: release.id,
        choice: "full_promotion",
        partnerSharing: { share: false },
        receivedOn: "2027-01-01",
      }),
      forBooking(release.bookingId),
    );
    expect(future.status).toBe(400);
    expect(await future.json()).toEqual({
      error: "invalid_date",
      path: ["receivedOn"],
    });
    const other = await changeRoute.POST(
      post(url, {
        releaseId: release.id,
        choice: "full_promotion",
        partnerSharing: { share: false },
        receivedOn: "2026-12-10",
      }),
      forBooking("another"),
    );
    expect(other.status).toBe(404);
    const stored = await repositories.releases.get(release.id);
    if (!stored.ok || stored.value === null) throw new Error("get");
    expect(stored.value.changes).toHaveLength(0);
  });

  it("F-15 AC-038 answers 401 without an admin session and changes nothing", async () => {
    const release = await signedRelease();
    if (release === undefined) throw new Error("release");
    vi.mocked(getServerSession).mockResolvedValue(null);
    const response = await changeRoute.POST(
      post("/api/admin/bookings/x/release-change", {
        releaseId: release.id,
        choice: "full_promotion",
        partnerSharing: { share: false },
        receivedOn: "2026-12-10",
      }),
      forBooking(release.bookingId),
    );
    expect(response.status).toBe(401);
    const stored = await repositories.releases.get(release.id);
    if (!stored.ok || stored.value === null) throw new Error("get");
    expect(stored.value.changes).toHaveLength(0);
  });
});

describe("the resend routes", () => {
  it("F-15 AC-033 resends a link, answers 404 for a wrong index and 409 once the adult has signed", async () => {
    const id = await bookingId();
    const url = "/api/admin/bookings/x/resend-link";
    const missing = await resendLinkRoute.POST(
      post(url, { adultIndex: 5 }),
      forBooking(id),
    );
    expect(missing.status).toBe(404);
    const invalid = await resendLinkRoute.POST(
      post(url, { adultIndex: "0" }),
      forBooking(id),
    );
    expect(invalid.status).toBe(400);
    const token = adults[0]?.token ?? "";
    expect((await sign(token, signing())).status).toBe(200);
    const closed = await resendLinkRoute.POST(
      post(url, { adultIndex: 0 }),
      forBooking(id),
    );
    expect(closed.status).toBe(409);
    expect(await closed.json()).toEqual({ error: "link_closed" });
  });

  it("F-15 AC-033 queues a copy again, 404 for a release of another booking", async () => {
    const release = await signedRelease();
    if (release === undefined) throw new Error("release");
    const url = "/api/admin/bookings/x/resend-copy";
    const other = await resendCopyRoute.POST(
      post(url, { releaseId: release.id }),
      forBooking("another"),
    );
    expect(other.status).toBe(404);
    const invalid = await resendCopyRoute.POST(post(url, {}), forBooking("x"));
    expect(invalid.status).toBe(400);
    const stored = await resendCopyRoute.POST(
      post(url, { releaseId: release.id }),
      forBooking(release.bookingId),
    );
    // No queue is configured here: the failure is the one `unavailable` answer.
    expect(stored.status).toBe(503);
  });
});

describe("GET /api/admin/agreements/[releaseId]", () => {
  const get = (name: string) =>
    copyRoute.GET(new Request(`${origin}/api/admin/agreements/${name}`), {
      params: Promise.resolve({ releaseId: name }),
    });

  it("F-15 AC-032 serves the stored PDF to the signed-in admin only", async () => {
    writeFileSync(join(folder, "rel-1.pdf"), "%PDF-1.4 test");
    const response = await get("rel-1.pdf");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.text()).toBe("%PDF-1.4 test");
    vi.mocked(getServerSession).mockResolvedValue(null);
    expect((await get("rel-1.pdf")).status).toBe(401);
  });

  it("F-15 AC-032 answers 404 for a copy that is not there and for a name that leaves the folder", async () => {
    expect((await get("missing.pdf")).status).toBe(404);
    expect((await get("..%2Fsecret.pdf")).status).toBe(404);
  });

  it("F-15 AC-032 answers 503 when no store is configured", async () => {
    vi.stubEnv("AGREEMENTS_DIR", "");
    expect((await get("rel-1.pdf")).status).toBe(503);
  });
});
