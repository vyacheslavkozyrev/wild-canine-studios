// @vitest-environment node
import {
  LAUNCH_SERVICES,
  type ReferrerDocument,
  type Service,
} from "@wcs/core";
import {
  createMemoryRepositories,
  seedContent,
  type Repositories,
} from "@wcs/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as bookRoute from "../app/api/book/route";
import * as codeRoute from "../app/api/book/referral-code/route";
import { setContentRepositories } from "../site/content";

// The routes of the booking form (F-14 AC-021, AC-034, AC-035, AC-036): over
// in-memory repositories and a faked Communication Services client.

vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));

const acs = vi.hoisted(() => ({ sent: [] as string[] }));
vi.mock("@wcs/server", async (importOriginal) => {
  const original = await importOriginal<typeof import("@wcs/server")>();
  return {
    ...original,
    createEmailService: (
      deps: Parameters<typeof original.createEmailService>[0],
    ) =>
      original.createEmailService({
        ...deps,
        createSender: () => ({
          send: (email) => {
            acs.sent.push(email.subject);
            return Promise.resolve({ ok: true });
          },
        }),
      }),
  };
});

const origin = "https://wildcaninestudios.com";
const now = new Date("2026-12-10T15:00:00.000Z");
const standard = (LAUNCH_SERVICES as readonly Service[]).find(
  (s) => s.availability !== "holiday",
) as Service;
let repositories: Repositories;
let n = 0;
let puts: ReturnType<typeof vi.spyOn>;

const referrer: ReferrerDocument = {
  id: "r1",
  type: "referrer",
  name: "Groomer",
  contact: "g@example.com",
  code: "GROOMER-10",
  sharePercent: 15,
  active: true,
  updatedAt: now.toISOString(),
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  vi.stubEnv("EMAIL_CONNECTION", "endpoint=https://acs.example/;accesskey=k");
  acs.sent.length = 0;
  repositories = createMemoryRepositories();
  await seedContent(repositories, now.toISOString());
  await repositories.referrers.put(referrer);
  puts = vi.spyOn(repositories.bookings, "put");
  setContentRepositories(repositories);
  // A fresh address per test keeps the shared guard's counters apart.
  n += 1;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const address = () => `203.0.113.${n}`;

function post(
  url: string,
  body: unknown,
  headers: Record<string, string> = {},
  raw?: string,
): Request {
  return new Request(`${origin}${url}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": `198.51.100.7, ${address()}:4711`,
      ...headers,
    },
    body: raw ?? JSON.stringify(body),
  });
}

const valid = (extra: object = {}) => ({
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
  otherAdults: [],
  ...extra,
});

const book = (body: unknown, headers?: Record<string, string>, raw?: string) =>
  bookRoute.POST(post("/api/book", body, headers, raw));

const noStore = (response: Response) =>
  expect(response.headers.get("cache-control")).toBe("no-store");

describe("POST /api/book", () => {
  it("F-14 AC-021 answers 200 with the receipt, stores the request and sends both emails", async () => {
    const response = await book(valid());
    expect(response.status).toBe(200);
    noStore(response);
    const body = (await response.json()) as { bookingId: string };
    const stored = await repositories.bookings.get(body.bookingId);
    expect(stored.ok && stored.value?.status).toBe("requested");
    expect(acs.sent).toHaveLength(2);
  });

  it("F-14 AC-036 refuses a body that is not JSON, with no stored data", async () => {
    const response = await book(undefined, undefined, "{not json");
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_json" });
    const wrongType = await book(valid(), { "content-type": "text/plain" });
    expect(wrongType.status).toBe(415);
    expect(puts).not.toHaveBeenCalled();
  });

  it("F-14 AC-036 refuses a body over 32 KiB, declared or streamed", async () => {
    const big = valid({ concerns: "x".repeat(33 * 1024) });
    const declared = await book(big, { "content-length": "40000" });
    expect(declared.status).toBe(413);
    const streamed = await book(big);
    expect(streamed.status).toBe(413);
    expect(puts).not.toHaveBeenCalled();
  });

  it("F-14 AC-036 refuses unknown fields with the path and code, never the value", async () => {
    const response = await book(valid({ surprise: "secret-value" }));
    expect(response.status).toBe(400);
    const text = await response.text();
    expect(JSON.parse(text)).toMatchObject({ error: "unknown_field" });
    expect(text).not.toContain("secret-value");
    const nested = await book(
      valid({
        client: {
          name: "Ann Lee",
          email: "ann@example.com",
          phone: "+1 847 555 0100",
          extra: "z",
        },
      }),
    );
    expect(await nested.json()).toEqual({
      error: "unknown_field",
      path: ["client"],
    });
  });

  it("F-14 AC-036 answers 400 with the path and code for an invalid field, never the value", async () => {
    const response = await book(
      valid({ client: { name: "Ann", email: "nobody-at-home", phone: "1" } }),
    );
    expect(response.status).toBe(400);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({
      error: "invalid_email",
      path: ["client", "email"],
    });
    expect(text).not.toContain("nobody-at-home");
  });

  it("F-14 AC-035 answers 429 from the sixth request of one address in an hour", async () => {
    for (let i = 0; i < 5; i += 1) {
      const ok = await book(valid({ location: `Park ${i}` }));
      expect(ok.status).toBe(200);
    }
    const limited = await book(valid({ location: "Park 6" }));
    expect(limited.status).toBe(429);
    expect(await limited.json()).toEqual({ error: "rate_limited" });
    noStore(limited);
  });

  it("F-14 AC-035 counts the last address of the proxy header, not the client's", async () => {
    for (let i = 0; i < 5; i += 1) {
      await book(valid({ location: `Park ${i}` }), {
        "x-forwarded-for": `198.51.100.${i}, ${address()}`,
      });
    }
    const limited = await book(valid({ location: "Park 6" }), {
      "x-forwarded-for": `198.51.100.99, ${address()}`,
    });
    expect(limited.status).toBe(429);
  });

  it("F-14 AC-034 gives a filled honeypot the normal receipt and stores nothing", async () => {
    const response = await book(valid({ website: "http://spam.example" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toHaveProperty("bookingId");
    expect(puts).not.toHaveBeenCalled();
    expect(acs.sent).toHaveLength(0);
  });

  it("F-14 AC-021 answers 503 when the store cannot be read", async () => {
    setContentRepositories({
      ...repositories,
      services: {
        ...repositories.services,
        get: () => Promise.reject(new Error("down")),
      },
    });
    // A client of its own: an identical request would get the earlier receipt.
    const response = await book(
      valid({
        client: {
          name: "Bo Down",
          email: "bo.down@example.com",
          phone: "+1 847 555 0111",
        },
      }),
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
  });

  it("F-14 AC-021 answers 405 to another method and logs nothing of the body", async () => {
    const spies = [
      vi.spyOn(console, "log"),
      vi.spyOn(console, "info"),
      vi.spyOn(console, "error"),
      vi.spyOn(console, "warn"),
    ];
    expect(bookRoute.GET().status).toBe(405);
    await book(valid({ concerns: "private-concern-text" }));
    const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls));
    expect(logged).not.toContain("private-concern-text");
    expect(logged).not.toContain("ann@example.com");
    expect(logged).not.toContain(address());
  });
});

describe("POST /api/book/referral-code", () => {
  const check = (body: unknown, raw?: string) =>
    codeRoute.POST(post("/api/book/referral-code", body, {}, raw));

  it("F-14 AC-004 answers the discount for a known code and false for another", async () => {
    const known = await check({ code: "groomer-10" });
    expect(known.status).toBe(200);
    noStore(known);
    expect(await known.json()).toMatchObject({ valid: true });
    const unknown = await check({ code: "NOPE-99" });
    expect(await unknown.json()).toEqual({ valid: false, discountPercent: 0 });
  });

  it("F-14 AC-036 refuses a missing code and a body that is not JSON", async () => {
    expect((await check({ code: 5 })).status).toBe(400);
    expect((await check(undefined, "{no")).status).toBe(400);
  });

  it("F-14 AC-035 answers 429 from the sixth check and never logs the code", async () => {
    const spies = [
      vi.spyOn(console, "log"),
      vi.spyOn(console, "info"),
      vi.spyOn(console, "error"),
    ];
    for (let i = 0; i < 5; i += 1) {
      expect((await check({ code: "GROOMER-10" })).status).toBe(200);
    }
    const limited = await check({ code: "GROOMER-10" });
    expect(limited.status).toBe(429);
    expect(JSON.stringify(spies.flatMap((s) => s.mock.calls))).not.toContain(
      "GROOMER",
    );
  });

  it("F-14 AC-035 keeps the check's counter apart from the request counter", async () => {
    for (let i = 0; i < 5; i += 1) await check({ code: "GROOMER-10" });
    expect((await book(valid())).status).toBe(200);
  });

  it("F-14 AC-004 answers 503 when the store cannot be read", async () => {
    setContentRepositories({
      ...repositories,
      referrers: {
        ...repositories.referrers,
        list: () => Promise.reject(new Error("down")),
      },
    });
    const response = await check({ code: "GROOMER-10" });
    expect(response.status).toBe(503);
  });
});
