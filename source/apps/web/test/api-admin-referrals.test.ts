// @vitest-environment node
import {
  createMemoryRepositories,
  seedContent,
  type Repositories,
} from "@wcs/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth/next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as payoutsRoute from "../app/api/admin/referrals/[id]/payouts/route";
import * as itemRoute from "../app/api/admin/referrals/[id]/route";
import * as rateRoute from "../app/api/admin/referrals/rate/route";
import * as collectionRoute from "../app/api/admin/referrals/route";
import { setContentRepositories } from "../site/content";

// The admin routes of the referrers (F-13 AC-007): add, edit, record a payout
// and save the discount rate; over in-memory repositories, a faked session
// and a fixed clock.

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));

const origin = "https://wildcaninestudios.com";
const now = "2026-12-07T15:00:00.000Z";
let repositories: Repositories;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(now));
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
  vi.mocked(revalidateTag).mockClear();
  repositories = createMemoryRepositories();
  await seedContent(repositories, now);
  setContentRepositories(repositories);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const referrer = {
  name: "Dana Lee",
  contact: "dana@example.com",
  code: "dana10",
  sharePercent: 10,
  active: true,
};
const context = (id: string) => ({ params: Promise.resolve({ id }) });

function request(method: string, body?: unknown): Request {
  return new Request(`${origin}/api/admin/referrals`, {
    method,
    headers: { origin, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function storedReferrers() {
  const all = await repositories.referrers.list();
  if (!all.ok) throw new Error("list");
  return all.value;
}

async function storedPayouts(id: string) {
  const all = await repositories.payouts.listByReferrer(id);
  if (!all.ok) throw new Error("list");
  return all.value;
}

async function add(): Promise<string> {
  const response = await collectionRoute.POST(request("POST", referrer), {});
  return ((await response.json()) as { id: string }).id;
}

async function earn(id: string, amountCents: number) {
  await repositories.referralShares.append({
    id: "share-1",
    type: "referralShare",
    referrerId: id,
    bookingId: "booking-1",
    amountCents,
    earnedAt: now,
    updatedAt: now,
  });
}

describe("F-13 AC-007 adding a referrer", () => {
  it("F-13 AC-007 answers 200 with the saved referrer, its new id and the code upper case", async () => {
    const response = await collectionRoute.POST(request("POST", referrer), {});
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      id: expect.any(String),
      code: "DANA10",
      name: "Dana Lee",
    });
    expect(await storedReferrers()).toHaveLength(1);
  });

  it("F-13 AC-007 answers 400 with the path and code, never the value, and writes nothing", async () => {
    const response = await collectionRoute.POST(
      request("POST", { ...referrer, sharePercent: 101 }),
      {},
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "invalid_percent",
      path: ["sharePercent"],
    });
    expect(await storedReferrers()).toEqual([]);
  });

  it("F-13 AC-007 answers 400 for a code another referrer has, without naming it", async () => {
    await add();
    const response = await collectionRoute.POST(
      request("POST", { ...referrer, name: "Other" }),
      {},
    );
    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).not.toContain("Dana");
    expect(await storedReferrers()).toHaveLength(1);
  });

  it("F-13 AC-007 answers 400 for a body that is not JSON", async () => {
    const bad = new Request(`${origin}/api/admin/referrals`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: "{",
    });
    expect((await collectionRoute.POST(bad, {})).status).toBe(400);
  });

  it("F-13 AC-007 answers 401 without a session and writes nothing", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);
    const response = await collectionRoute.POST(request("POST", referrer), {});
    expect(response.status).toBe(401);
    expect(await storedReferrers()).toEqual([]);
  });

  it("F-13 AC-007 answers 503 when the repository cannot be used", async () => {
    vi.spyOn(repositories.referrers, "list").mockRejectedValue(new Error("x"));
    const response = await collectionRoute.POST(request("POST", referrer), {});
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
  });

  it("F-13 AC-007 answers 405 to other methods", async () => {
    const response = await collectionRoute.GET(request("GET"), {});
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
  });
});

describe("F-13 AC-007 editing a referrer", () => {
  it("F-13 AC-007 saves the edit under the same id", async () => {
    const id = await add();
    const response = await itemRoute.PUT(
      request("PUT", { ...referrer, active: false }),
      context(id),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id, active: false });
    expect(await storedReferrers()).toHaveLength(1);
  });

  it("F-13 AC-007 answers 404 for an id not stored and writes nothing", async () => {
    const response = await itemRoute.PUT(
      request("PUT", referrer),
      context("missing"),
    );
    expect(response.status).toBe(404);
    expect(await storedReferrers()).toEqual([]);
  });

  it("F-13 AC-007 answers 401 without a session", async () => {
    const id = await add();
    vi.mocked(getServerSession).mockResolvedValue(null);
    const response = await itemRoute.PUT(
      request("PUT", { ...referrer, active: false }),
      context(id),
    );
    expect(response.status).toBe(401);
    expect((await storedReferrers())[0]?.active).toBe(true);
  });

  it("F-13 AC-007 answers 405 to other methods", async () => {
    const response = await itemRoute.DELETE(request("DELETE"), context("x"));
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("PUT");
  });
});

describe("F-13 AC-007 recording a payout", () => {
  const payout = { date: "2026-12-07", amount: "12.50", note: "Cash" };

  it("F-13 AC-007 records the payout with the amount in cents", async () => {
    const id = await add();
    await earn(id, 2000);
    const response = await payoutsRoute.POST(
      request("POST", payout),
      context(id),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      referrerId: id,
      amountCents: 1250,
      paidAt: "2026-12-07",
    });
    expect(await storedPayouts(id)).toHaveLength(1);
  });

  it("F-13 AC-007 answers 400 payout_exceeds_owed and writes nothing", async () => {
    const id = await add();
    await earn(id, 1000);
    const response = await payoutsRoute.POST(
      request("POST", payout),
      context(id),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "payout_exceeds_owed",
    });
    expect(await storedPayouts(id)).toEqual([]);
  });

  it.each([
    ["0.01", 1],
    ["0.50", 50],
  ])(
    "F-13 AC-018 records a payout of $%s, below F-11's $1.00 minimum",
    async (amount, cents) => {
      const id = await add();
      await earn(id, 50);
      const response = await payoutsRoute.POST(
        request("POST", { ...payout, amount }),
        context(id),
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ amountCents: cents });
    },
  );

  it.each([["abc"], [""], [undefined], ["0"], ["0.00"], ["-1"]])(
    "F-13 AC-007 answers 400 invalid_amount for the amount %j",
    async (amount) => {
      const id = await add();
      await earn(id, 2000);
      const response = await payoutsRoute.POST(
        request("POST", { ...payout, amount }),
        context(id),
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        error: "invalid_amount",
        path: ["amountCents"],
      });
      expect(await storedPayouts(id)).toEqual([]);
    },
  );

  it("F-13 AC-007 answers 404 for an unknown referrer", async () => {
    const response = await payoutsRoute.POST(
      request("POST", payout),
      context("missing"),
    );
    expect(response.status).toBe(404);
  });

  it("F-13 AC-007 answers 401 without a session and writes nothing", async () => {
    const id = await add();
    await earn(id, 2000);
    vi.mocked(getServerSession).mockResolvedValue(null);
    const response = await payoutsRoute.POST(
      request("POST", payout),
      context(id),
    );
    expect(response.status).toBe(401);
    expect(await storedPayouts(id)).toEqual([]);
  });

  it("F-13 AC-007 answers 405 to other methods", async () => {
    const response = await payoutsRoute.PUT(request("PUT"), context("x"));
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
  });
});

describe("F-13 AC-007 saving the discount rate", () => {
  it("F-13 AC-007 saves the rate and answers 200 with the settings", async () => {
    const response = await rateRoute.PUT(request("PUT", { percent: 15 }), {});
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      referralDiscountPercent: 15,
    });
    expect(revalidateTag).toHaveBeenCalled();
  });

  it.each([[101], [-1], [1.5], ["10"], [undefined]])(
    "F-13 AC-007 answers 400 for the rate %j and changes nothing",
    async (percent) => {
      const response = await rateRoute.PUT(request("PUT", { percent }), {});
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        error: expect.any(String),
      });
      expect(revalidateTag).not.toHaveBeenCalled();
    },
  );

  it("F-13 AC-007 answers 401 without a session", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);
    const response = await rateRoute.PUT(request("PUT", { percent: 15 }), {});
    expect(response.status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("F-13 AC-007 answers 405 to other methods", async () => {
    const response = await rateRoute.POST(request("POST"), {});
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("PUT");
  });
});
