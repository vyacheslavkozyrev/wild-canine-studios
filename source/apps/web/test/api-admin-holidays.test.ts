// @vitest-environment node
import {
  createMemoryRepositories,
  HOLIDAY_TAG,
  type Repositories,
} from "@wcs/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth/next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as itemRoute from "../app/api/admin/holidays/[id]/route";
import * as slotsRoute from "../app/api/admin/holidays/[id]/slots/route";
import * as collectionRoute from "../app/api/admin/holidays/route";
import { setContentRepositories } from "../site/content";

// The admin routes of the holiday dates (F-12 AC-026): add, edit, delete and
// close or reopen a slot; over in-memory repositories, a faked session and a
// fixed clock.

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));

const origin = "https://wildcaninestudios.com";
const now = "2026-12-07T15:00:00.000Z";
let repositories: Repositories;

beforeEach(() => {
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
  setContentRepositories(repositories);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const entry = {
  date: "2026-12-20",
  windows: [
    { startTime: "10:00", endTime: "10:20" },
    { startTime: "10:20", endTime: "10:40" },
    { startTime: "10:40", endTime: "11:00" },
  ],
  deliveryDate: "2026-12-23",
  published: false,
};
const context = (id: string) => ({ params: Promise.resolve({ id }) });

function request(method: string, body?: unknown): Request {
  return new Request(`${origin}/api/admin/holidays`, {
    method,
    headers: { origin, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function stored() {
  const all = await repositories.holidayDates.list();
  if (!all.ok) throw new Error("list");
  return all.value;
}

async function add(): Promise<string> {
  const response = await collectionRoute.POST(request("POST", entry), {});
  const saved = (await response.json()) as { id: string };
  vi.mocked(revalidateTag).mockClear();
  return saved.id;
}

describe("F-12 AC-026 adding a holiday date", () => {
  it("F-12 AC-026 answers 200 with the saved date and its new id", async () => {
    const response = await collectionRoute.POST(request("POST", entry), {});
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const saved = (await response.json()) as { id: string; slots: unknown[] };
    expect(saved.slots).toHaveLength(3);
    expect(await stored()).toHaveLength(1);
    expect(revalidateTag).toHaveBeenCalledWith(HOLIDAY_TAG, { expire: 0 });
  });

  it("F-12 AC-026 answers 400 with the path and code, never the value, and writes nothing", async () => {
    const response = await collectionRoute.POST(
      request("POST", {
        ...entry,
        windows: [{ startTime: "10:00", endTime: "09:00" }],
      }),
      {},
    );
    expect(response.status).toBe(400);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.error).toEqual(expect.any(String));
    expect(body.path).toEqual(expect.any(Array));
    expect(JSON.stringify(body)).not.toContain("09:00");
    expect(await stored()).toEqual([]);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("F-12 AC-026 answers 400 for a body that is not JSON", async () => {
    const bad = new Request(`${origin}/api/admin/holidays`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: "{",
    });
    expect((await collectionRoute.POST(bad, {})).status).toBe(400);
  });

  it("F-12 AC-026 answers 401 without a session and writes nothing", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);
    const response = await collectionRoute.POST(request("POST", entry), {});
    expect(response.status).toBe(401);
    expect(await stored()).toEqual([]);
  });

  it("F-12 AC-026 answers 405 to other methods", async () => {
    const response = await collectionRoute.GET(request("GET"), {});
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
  });
});

describe("F-12 AC-026 windows of a holiday date", () => {
  it("F-12 AC-026 AC-003 saves several windows as sessions with their end times", async () => {
    const response = await collectionRoute.POST(
      request("POST", {
        ...entry,
        windows: [
          { startTime: "14:00", endTime: "14:45" },
          { startTime: "10:00", endTime: "10:20" },
        ],
      }),
      {},
    );
    expect(response.status).toBe(200);
    const saved = (await response.json()) as {
      slots: { startTime: string; endTime: string }[];
    };
    expect(saved.slots.map((s) => [s.startTime, s.endTime])).toEqual([
      ["10:00", "10:20"],
      ["14:00", "14:45"],
    ]);
  });

  it("F-12 AC-026 AC-004 answers 400 naming the overlapping window and writes nothing", async () => {
    const response = await collectionRoute.POST(
      request("POST", {
        ...entry,
        windows: [
          { startTime: "10:00", endTime: "11:00" },
          { startTime: "10:30", endTime: "11:30" },
        ],
      }),
      {},
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "invalid_time",
      path: ["windows", 1, "startTime"],
    });
    expect(await stored()).toEqual([]);
  });

  it("F-12 AC-026 AC-004 answers 400 naming the window whose end is not after its start", async () => {
    const response = await collectionRoute.POST(
      request("POST", {
        ...entry,
        windows: [
          { startTime: "10:00", endTime: "10:20" },
          { startTime: "11:00", endTime: "10:30" },
        ],
      }),
      {},
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "invalid_time",
      path: ["windows", 1, "endTime"],
    });
  });

  it.each([
    ["an empty list", []],
    ["no list", undefined],
  ])(
    "F-12 AC-026 AC-004 answers 400 for %s of windows",
    async (_n, windows) => {
      const response = await collectionRoute.POST(
        request("POST", { ...entry, windows }),
        {},
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ path: ["windows"] });
      expect(await stored()).toEqual([]);
    },
  );

  it("F-12 AC-026 AC-012 answers 400 schedule_locked naming the window of a held session", async () => {
    const id = await add();
    const [doc] = await stored();
    if (!doc) throw new Error("no date");
    await repositories.holidayDates.put({
      ...doc,
      slots: doc.slots.map((s, i) => (i === 1 ? { ...s, status: "held" } : s)),
    });
    const response = await itemRoute.PUT(
      request("PUT", {
        ...entry,
        windows: [entry.windows[0], entry.windows[2]],
      }),
      context(id),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "schedule_locked" });
    expect((await stored())[0]?.slots).toHaveLength(3);
  });

  it("F-12 AC-026 AC-012 saves an edit that keeps the held window and adds one", async () => {
    const id = await add();
    const [doc] = await stored();
    if (!doc) throw new Error("no date");
    await repositories.holidayDates.put({
      ...doc,
      slots: doc.slots.map((s, i) => (i === 1 ? { ...s, status: "held" } : s)),
    });
    const response = await itemRoute.PUT(
      request("PUT", {
        ...entry,
        windows: [...entry.windows, { startTime: "13:00", endTime: "13:30" }],
      }),
      context(id),
    );
    expect(response.status).toBe(200);
    const slots = (await stored())[0]?.slots ?? [];
    expect(slots).toHaveLength(4);
    expect(slots[1]?.status).toBe("held");
  });

  it("F-12 AC-026 answers 503 unavailable when the write fails", async () => {
    const logged = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    vi.spyOn(repositories.holidayDates, "put").mockResolvedValue({
      ok: false,
      error: { code: "unavailable", documentType: "holidayDate" },
    });
    const response = await collectionRoute.POST(request("POST", entry), {});
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
    expect(revalidateTag).not.toHaveBeenCalled();
    expect(logged.mock.calls.flat().join(" ")).not.toMatch(/2026|10:|windows/);
  });
});

describe("F-12 AC-026 editing a holiday date", () => {
  it("F-12 AC-026 saves a stored date under the id of the path", async () => {
    const id = await add();
    const response = await itemRoute.PUT(
      request("PUT", { ...entry, deliveryDate: "2026-12-24", id: "other" }),
      context(id),
    );
    expect(response.status).toBe(200);
    const all = await stored();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ id, deliveryDate: "2026-12-24" });
    expect(revalidateTag).toHaveBeenCalledWith(HOLIDAY_TAG, { expire: 0 });
  });

  it("F-12 AC-026 answers 404 for an unknown id and writes nothing", async () => {
    const response = await itemRoute.PUT(
      request("PUT", entry),
      context("missing"),
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "not_found" });
    expect(await stored()).toEqual([]);
  });

  it("F-12 AC-026 answers 400 with the code for a locked schedule", async () => {
    const id = await add();
    const [doc] = await stored();
    if (!doc) throw new Error("no date");
    await repositories.holidayDates.put({
      ...doc,
      slots: doc.slots.map((s, i) => (i === 0 ? { ...s, status: "held" } : s)),
    });
    const response = await itemRoute.PUT(
      request("PUT", {
        ...entry,
        windows: [
          { startTime: "10:00", endTime: "10:10" },
          ...entry.windows.slice(1),
        ],
      }),
      context(id),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "schedule_locked" });
  });

  it("F-12 AC-026 answers 405 to other methods", async () => {
    const response = await itemRoute.POST(request("POST"), context("x"));
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("PUT, DELETE");
  });
});

describe("F-12 AC-026 deleting a holiday date", () => {
  it("F-12 AC-026 deletes a date and revalidates holidays", async () => {
    const id = await add();
    const response = await itemRoute.DELETE(request("DELETE"), context(id));
    expect(response.status).toBe(200);
    expect(await stored()).toEqual([]);
    expect(revalidateTag).toHaveBeenCalledWith(HOLIDAY_TAG, { expire: 0 });
  });

  it("F-12 AC-026 answers 404 for an unknown id", async () => {
    const response = await itemRoute.DELETE(
      request("DELETE"),
      context("missing"),
    );
    expect(response.status).toBe(404);
  });

  it("F-12 AC-026 refuses to delete a date with a booked slot", async () => {
    const id = await add();
    const [doc] = await stored();
    if (!doc) throw new Error("no date");
    await repositories.holidayDates.put({
      ...doc,
      slots: doc.slots.map((s, i) =>
        i === 0 ? { ...s, status: "booked" } : s,
      ),
    });
    const response = await itemRoute.DELETE(request("DELETE"), context(id));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "has_held_or_booked_slots",
    });
    expect(await stored()).toHaveLength(1);
  });
});

describe("F-12 AC-026 closing and reopening a slot", () => {
  it("F-12 AC-026 closes a free slot and reopens it", async () => {
    const id = await add();
    const closed = await slotsRoute.PUT(
      request("PUT", { startTime: "10:20", closed: true }),
      context(id),
    );
    expect(closed.status).toBe(200);
    expect((await stored())[0]?.slots.map((s) => s.status)).toEqual([
      "free",
      "closed",
      "free",
    ]);
    const reopened = await slotsRoute.PUT(
      request("PUT", { startTime: "10:20", closed: false }),
      context(id),
    );
    expect(reopened.status).toBe(200);
    expect((await stored())[0]?.slots[1]?.status).toBe("free");
    expect(revalidateTag).toHaveBeenCalledWith(HOLIDAY_TAG, { expire: 0 });
  });

  it("F-12 AC-026 answers 400 for an unknown start time and a bad body", async () => {
    const id = await add();
    const unknown = await slotsRoute.PUT(
      request("PUT", { startTime: "09:00", closed: true }),
      context(id),
    );
    expect(unknown.status).toBe(400);
    const noFlag = await slotsRoute.PUT(
      request("PUT", { startTime: "10:00" }),
      context(id),
    );
    expect(noFlag.status).toBe(400);
    expect(await noFlag.json()).toEqual({
      error: "invalid_input",
      path: ["closed"],
    });
    const noTime = await slotsRoute.PUT(
      request("PUT", { closed: true }),
      context(id),
    );
    expect(await noTime.json()).toEqual({
      error: "invalid_input",
      path: ["startTime"],
    });
  });

  it("F-12 AC-026 answers 404 for an unknown id and 400 for a held slot", async () => {
    const missing = await slotsRoute.PUT(
      request("PUT", { startTime: "10:00", closed: true }),
      context("missing"),
    );
    expect(missing.status).toBe(404);
    const id = await add();
    const [doc] = await stored();
    if (!doc) throw new Error("no date");
    await repositories.holidayDates.put({
      ...doc,
      slots: doc.slots.map((s, i) => (i === 0 ? { ...s, status: "held" } : s)),
    });
    const held = await slotsRoute.PUT(
      request("PUT", { startTime: "10:00", closed: true }),
      context(id),
    );
    expect(held.status).toBe(400);
    expect(await held.json()).toMatchObject({ error: "slot_not_closable" });
  });
});
