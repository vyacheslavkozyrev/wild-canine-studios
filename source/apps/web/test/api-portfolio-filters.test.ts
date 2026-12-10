// @vitest-environment node
import { PORTFOLIO_FILTERS_ID, type PortfolioFilterItem } from "@wcs/core";
import {
  createMemoryRepositories,
  PORTFOLIO_TAG,
  seedContent,
  type Repositories,
} from "@wcs/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth/next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as orderRoute from "../app/api/admin/portfolio/filters/order/route";
import * as filtersRoute from "../app/api/admin/portfolio/filters/route";
import { setContentRepositories } from "../site/content";

// The admin routes of the portfolio filter list (F-31 AC-007 to AC-010): add,
// rename, reorder and remove; over in-memory repositories, a faked session
// and a fixed clock.

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));

const origin = "https://wildcaninestudios.com";
const now = "2026-12-09T15:00:00.000Z";
const stamp = "2026-12-01T10:00:00.000Z";
let repositories: Repositories;

const filter = (key: string, en: string, es: string): PortfolioFilterItem => ({
  key,
  name: { en, es },
});

async function store(list: readonly PortfolioFilterItem[]) {
  await repositories.portfolioFilters.put({
    id: PORTFOLIO_FILTERS_ID,
    type: "portfolioFilters",
    filters: list,
    updatedAt: stamp,
  });
}

async function keys() {
  const found = await repositories.portfolioFilters.get();
  if (!found.ok || found.value === null) throw new Error("list");
  return found.value.filters.map((item) => item.key);
}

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
  setContentRepositories(repositories);
  await store([
    filter("dogs", "Dogs", "Perros"),
    filter("cats", "Cats", "Gatos"),
  ]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function request(method: string, body?: unknown): Request {
  return new Request(`${origin}/api/admin/portfolio/filters`, {
    method,
    headers: { origin, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const call = (route: typeof filtersRoute, method: "POST" | "PUT" | "DELETE") =>
  route[method] as (r: Request, c: unknown) => Promise<Response>;

describe("F-31 AC-007 add a filter", () => {
  it("F-31 AC-007 adds at the end with a key from the English name and revalidates", async () => {
    const response = await filtersRoute.POST(
      request("POST", { name: { en: "Holiday", es: "Fiesta" } }),
      {},
    );
    expect(response.status).toBe(200);
    expect(await keys()).toEqual(["dogs", "cats", "holiday"]);
    const body = (await response.json()) as { updatedAt: string };
    expect(body.updatedAt).toBe(now);
    expect(revalidateTag).toHaveBeenCalledWith(
      PORTFOLIO_TAG,
      expect.anything(),
    );
  });

  it("F-31 AC-007 refuses an empty name with its field path and stores nothing", async () => {
    const response = await filtersRoute.POST(
      request("POST", { name: { en: "", es: "Fiesta" } }),
      {},
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ path: ["name", "en"] });
    expect(await keys()).toEqual(["dogs", "cats"]);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("F-31 AC-007 refuses a duplicate name within a language", async () => {
    const response = await filtersRoute.POST(
      request("POST", { name: { en: "dogs", es: "Otro" } }),
      {},
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "duplicate_name",
      path: ["name", "en"],
    });
  });

  it("F-31 AC-007 refuses a 13th filter", async () => {
    await store(
      Array.from({ length: 12 }, (_, i) =>
        filter(`f${String(i)}`, `Name ${String(i)}`, `Nombre ${String(i)}`),
      ),
    );
    const response = await filtersRoute.POST(
      request("POST", { name: { en: "One more", es: "Uno más" } }),
      {},
    );
    expect(response.status).toBe(400);
    expect((await keys()).length).toBe(12);
  });

  it("F-31 AC-007 answers 400 to a body that is not JSON", async () => {
    const bad = new Request(`${origin}/api/admin/portfolio/filters`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: "{",
    });
    expect((await filtersRoute.POST(bad, {})).status).toBe(400);
  });
});

describe("F-31 AC-008 rename a filter", () => {
  it("F-31 AC-008 keeps the key and the place", async () => {
    const response = await call(filtersRoute, "PUT")(
      request("PUT", { key: "cats", name: { en: "Kittens", es: "Gatitos" } }),
      {},
    );
    expect(response.status).toBe(200);
    expect(await keys()).toEqual(["dogs", "cats"]);
    const found = await repositories.portfolioFilters.get();
    expect(found.ok && found.value?.filters[1]?.name.en).toBe("Kittens");
    expect(revalidateTag).toHaveBeenCalled();
  });

  it("F-31 AC-008 answers 404 for a key that is not stored", async () => {
    const response = await call(filtersRoute, "PUT")(
      request("PUT", { key: "birds", name: { en: "Birds", es: "Aves" } }),
      {},
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: "not_found" });
  });

  it.each([
    ["no key", {}],
    ["a key that is not a text", { key: 7 }],
  ])("F-31 AC-008 answers 404 to %s and stores nothing", async (_, extra) => {
    const response = await call(filtersRoute, "PUT")(
      request("PUT", { ...extra, name: { en: "Birds", es: "Aves" } }),
      {},
    );
    expect(response.status).toBe(404);
    expect(await keys()).toEqual(["dogs", "cats"]);
  });

  it("F-31 AC-008 refuses a duplicate name", async () => {
    const response = await call(filtersRoute, "PUT")(
      request("PUT", { key: "cats", name: { en: "Dogs", es: "Gatos" } }),
      {},
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "duplicate_name" });
  });
});

describe("F-31 AC-009 reorder the filters", () => {
  const put = (body: unknown) => orderRoute.PUT(request("PUT", body), {});

  it("F-31 AC-009 saves a new order", async () => {
    const response = await put({ keys: ["cats", "dogs"] });
    expect(response.status).toBe(200);
    expect(await keys()).toEqual(["cats", "dogs"]);
    expect(revalidateTag).toHaveBeenCalled();
  });

  it.each([
    ["a missing key", { keys: ["cats"] }],
    ["an unknown key", { keys: ["cats", "birds"] }],
    ["a repeated key", { keys: ["cats", "cats"] }],
    ["no keys", {}],
  ])(
    "F-31 AC-009 refuses %s as invalid_order and stores nothing",
    async (_, body) => {
      const response = await put(body);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: "invalid_order",
        path: ["keys"],
      });
      expect(await keys()).toEqual(["dogs", "cats"]);
      expect(revalidateTag).not.toHaveBeenCalled();
    },
  );
});

describe("F-31 AC-010 remove a filter", () => {
  it("F-31 AC-010 removes an unused filter", async () => {
    const response = await call(filtersRoute, "DELETE")(
      request("DELETE", { key: "cats" }),
      {},
    );
    expect(response.status).toBe(200);
    expect(await keys()).toEqual(["dogs"]);
    expect(revalidateTag).toHaveBeenCalled();
  });

  it("F-31 AC-010 refuses the last filter with a 409 and stores nothing", async () => {
    await store([filter("dogs", "Dogs", "Perros")]);
    const response = await call(filtersRoute, "DELETE")(
      request("DELETE", { key: "dogs" }),
      {},
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: "last_filter" });
    expect(await keys()).toEqual(["dogs"]);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("F-31 AC-010 refuses a filter that a photo uses with a 409", async () => {
    await seedContent(repositories, stamp);
    await store([
      filter("dogs", "Dogs", "Perros"),
      filter("cats", "Cats", "Gatos"),
    ]);
    const listed = await repositories.portfolioPhotos.list();
    const first = listed.ok ? listed.value[0] : undefined;
    if (!first) throw new Error("seeded photo");
    await repositories.portfolioPhotos.put({ ...first, filters: ["cats"] });
    const response = await call(filtersRoute, "DELETE")(
      request("DELETE", { key: "cats" }),
      {},
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: "filter_in_use" });
    expect(await keys()).toEqual(["dogs", "cats"]);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});

describe("F-31 AC-007 other methods", () => {
  it("F-31 AC-007 answers 405 to a method the route does not serve", async () => {
    expect((await filtersRoute.GET(request("GET"), {})).status).toBe(405);
    expect((await orderRoute.POST(request("POST", {}), {})).status).toBe(405);
  });
});
