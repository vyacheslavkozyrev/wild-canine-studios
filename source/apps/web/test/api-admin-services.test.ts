// @vitest-environment node
import {
  CATALOG_TAG,
  createMemoryRepositories,
  seedContent,
  type Repositories,
} from "@wcs/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth/next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as pricingRoute from "../app/api/admin/pricing/route";
import * as serviceRoute from "../app/api/admin/services/[id]/route";
import * as orderRoute from "../app/api/admin/services/order/route";
import * as servicesRoute from "../app/api/admin/services/route";
import { setContentRepositories } from "../site/content";

// The admin routes of the catalog (F-11 AC-008, AC-023): save a service, add
// a service, save the order, save the prices and delivery; over the seeded
// in-memory repositories, a faked session and a fixed clock.

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));

const origin = "https://wildcaninestudios.com";
const seededAt = "2026-12-01T10:00:00.000Z";
const now = "2026-12-06T09:30:00.000Z";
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
  await seedContent(repositories, seededAt);
  setContentRepositories(repositories);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const noContext = {};
const service = (id: string) => ({ params: Promise.resolve({ id }) });

function request(method: string, body?: unknown): Request {
  return new Request(`${origin}/api/admin/services`, {
    method,
    headers: { origin, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function catalog() {
  const services = await repositories.services.list();
  const pricing = await repositories.pricingSettings.get();
  if (!services.ok || !pricing.ok) throw new Error("no catalog");
  return { services: services.value, pricing: pricing.value };
}

/** Gotcha Day as the service form sends it, with its price typed in dollars. */
const gotchaForm = {
  name: { en: "Gotcha Day", es: "Día de adopción" },
  description: { en: "Celebrate the day.", es: "Celebre el día." },
  sessionMinutes: 45,
  photoCount: 10,
  price: "180.50",
  availability: "any_date",
  active: true,
};

const newService = {
  ...gotchaForm,
  name: { en: "Birthday party", es: "Fiesta de cumpleaños" },
  price: "150",
};

const prices = { deposit: "25.00", extraPhoto: "12.5", deliveryDays: 10 };

describe("F-11 AC-008 saving a service through the admin route", () => {
  it("F-11 AC-008 PUT saves with the current time, keeps the sort order and revalidates the catalog", async () => {
    const response = await serviceRoute.PUT(
      request("PUT", gotchaForm),
      service("gotcha-day"),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const { name, description, sessionMinutes, photoCount } = gotchaForm;
    const saved = {
      id: "gotcha-day",
      type: "service",
      name,
      description,
      sessionMinutes,
      photoCount,
      priceCents: 18050,
      availability: "any_date",
      sortOrder: 2,
      active: true,
      updatedAt: now,
    };
    expect(await response.json()).toEqual(saved);
    const { services } = await catalog();
    expect(services.find(({ id }) => id === "gotcha-day")).toEqual(saved);
    expect(vi.mocked(revalidateTag).mock.calls).toEqual([
      [CATALOG_TAG, { expire: 0 }],
    ]);
  });

  it("F-11 AC-008 an inactive service is saved as inactive", async () => {
    const response = await serviceRoute.PUT(
      request("PUT", { ...gotchaForm, active: false }),
      service("gotcha-day"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ active: false });
  });

  it("F-11 AC-023 an unknown service answers 404 and writes nothing", async () => {
    const before = await catalog();
    const response = await serviceRoute.PUT(
      request("PUT", gotchaForm),
      service("puppy-party"),
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "not_found" });
    expect(await catalog()).toEqual(before);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});

describe("F-11 AC-023 the answers of the catalog routes", () => {
  it.each([
    ["an empty price", { price: "" }, "invalid_amount", ["priceCents"]],
    ["a price with $", { price: "$175" }, "invalid_amount", ["priceCents"]],
    ["a price as a number", { price: 175 }, "invalid_amount", ["priceCents"]],
    ["a price under $1.00", { price: "0.99" }, "below_minimum", ["priceCents"]],
    [
      "a price under the deposit after the discount",
      { price: "22.00" },
      "price_below_deposit",
      ["priceCents"],
    ],
    [
      "an empty Spanish name",
      { name: { en: "Gotcha Day", es: "" } },
      "invalid_text",
      ["name", "es"],
    ],
    [
      "a photo count of 1.5",
      { photoCount: 1.5 },
      "invalid_count",
      ["photoCount"],
    ],
    [
      "a changed availability",
      { availability: "holiday" },
      "availability_fixed",
      ["availability"],
    ],
    [
      "the last active service made inactive",
      { active: false },
      "last_active_service",
      ["services"],
    ],
  ])(
    "F-11 AC-023 saving a service with %s answers 400 with the code and path, never the value",
    async (_, change, code, path) => {
      if (code === "last_active_service") {
        for (const id of ["holiday-mini", "standard"]) {
          const stored = await repositories.services.get(id);
          if (!stored.ok || stored.value === null) throw new Error(id);
          await repositories.services.put({ ...stored.value, active: false });
        }
      }
      const before = await catalog();
      const response = await serviceRoute.PUT(
        request("PUT", { ...gotchaForm, ...change }),
        service("gotcha-day"),
      );
      expect(response.status).toBe(400);
      const text = await response.text();
      expect(JSON.parse(text)).toEqual({ error: code, path });
      for (const value of Object.values(change)) {
        if (typeof value === "string" && value !== "") {
          expect(text).not.toContain(value);
        }
      }
      expect(await catalog()).toEqual(before);
      expect(revalidateTag).not.toHaveBeenCalled();
    },
  );

  it.each([
    [
      "save a service",
      () => serviceRoute.PUT(request("PUT", gotchaForm), service("gotcha-day")),
    ],
    [
      "add a service",
      () => servicesRoute.POST(request("POST", newService), noContext),
    ],
    [
      "save the order",
      () =>
        orderRoute.PUT(
          request("PUT", { ids: ["standard", "gotcha-day", "holiday-mini"] }),
          noContext,
        ),
    ],
    [
      "save the prices",
      () => pricingRoute.PUT(request("PUT", prices), noContext),
    ],
  ])(
    "F-11 AC-023 %s answers 503 unavailable when the store is down and revalidates nothing",
    async (_, send) => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      vi.spyOn(repositories.services, "list").mockRejectedValue(
        new Error("down"),
      );
      vi.spyOn(repositories.pricingSettings, "get").mockRejectedValue(
        new Error("down"),
      );
      const response = await send();
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: "unavailable" });
      expect(revalidateTag).not.toHaveBeenCalled();
    },
  );

  it("F-11 AC-023 a body that is not JSON answers 400 invalid_json", async () => {
    const response = await pricingRoute.PUT(
      new Request(`${origin}/api/admin/pricing`, {
        method: "PUT",
        headers: { origin, "content-type": "application/json" },
        body: "{",
      }),
      noContext,
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_json" });
  });

  it("F-11 AC-023 no route logs the request body", async () => {
    const logs = [
      vi.spyOn(console, "log").mockImplementation(() => undefined),
      vi.spyOn(console, "info").mockImplementation(() => undefined),
      vi.spyOn(console, "warn").mockImplementation(() => undefined),
      vi.spyOn(console, "error").mockImplementation(() => undefined),
    ];
    vi.spyOn(repositories.services, "put").mockRejectedValue(new Error("down"));
    await serviceRoute.PUT(request("PUT", gotchaForm), service("gotcha-day"));
    await servicesRoute.POST(request("POST", newService), noContext);
    await pricingRoute.PUT(
      request("PUT", { ...prices, deposit: "x9" }),
      noContext,
    );
    for (const log of logs) {
      const written = JSON.stringify(log.mock.calls);
      for (const value of ["Gotcha Day", "Birthday party", "180.50", "x9"]) {
        expect(written).not.toContain(value);
      }
    }
  });

  it.each([
    [
      "the services route",
      servicesRoute,
      "POST",
      ["GET", "PUT", "PATCH", "DELETE", "OPTIONS"],
    ],
    [
      "a service's route",
      serviceRoute,
      "PUT",
      ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    ],
    [
      "the order route",
      orderRoute,
      "PUT",
      ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    ],
    [
      "the pricing route",
      pricingRoute,
      "PUT",
      ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    ],
  ] as const)(
    "F-11 AC-023 %s answers 405 to other methods",
    async (_, route, allow, methods) => {
      const handlers = route as unknown as Record<
        string,
        (request: Request, context: unknown) => Promise<Response>
      >;
      for (const method of methods) {
        const handler = handlers[method];
        if (handler === undefined) throw new Error(method);
        const response = await handler(request(method), service("gotcha-day"));
        expect(response.status, method).toBe(405);
        expect(response.headers.get("Allow")).toBe(allow);
      }
    },
  );
});

describe("F-11 AC-023 adding a service through the admin route", () => {
  it("F-11 AC-023 POST adds the service last and answers it with its new id", async () => {
    const response = await servicesRoute.POST(
      request("POST", newService),
      noContext,
    );
    expect(response.status).toBe(200);
    const added = (await response.json()) as Record<string, unknown>;
    expect(added).toMatchObject({
      id: "birthday-party",
      priceCents: 15000,
      sortOrder: 4,
      updatedAt: now,
    });
    const { services } = await catalog();
    expect(services.find(({ id }) => id === "birthday-party")).toEqual(added);
    expect(vi.mocked(revalidateTag).mock.calls).toEqual([
      [CATALOG_TAG, { expire: 0 }],
    ]);
  });

  it.each([
    ["New", "new-2"],
    ["Order", "order-2"],
  ])(
    "F-11 AC-013 a service named %j gets the id %j, not a reserved admin path",
    async (en, id) => {
      const response = await servicesRoute.POST(
        request("POST", { ...newService, name: { en, es: en } }),
        noContext,
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ id });
      const saved = await serviceRoute.PUT(
        request("PUT", { ...newService, name: { en, es: en } }),
        service(id),
      );
      expect(saved.status).toBe(200);
    },
  );

  it.each([
    ["a missing price", { price: undefined }, "invalid_amount", ["priceCents"]],
    [
      "no availability",
      { availability: undefined },
      "invalid_input",
      ["availability"],
    ],
  ])(
    "F-11 AC-023 adding with %s answers 400 with the code and path and adds nothing",
    async (_, change, code, path) => {
      const before = await catalog();
      const response = await servicesRoute.POST(
        request("POST", { ...newService, ...change }),
        noContext,
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: code, path });
      expect(await catalog()).toEqual(before);
      expect(revalidateTag).not.toHaveBeenCalled();
    },
  );
});

describe("F-11 AC-023 saving the order through the admin route", () => {
  it("F-11 AC-023 PUT writes the new order and answers the services in it", async () => {
    const ids = ["standard", "gotcha-day", "holiday-mini"];
    const response = await orderRoute.PUT(request("PUT", { ids }), noContext);
    expect(response.status).toBe(200);
    const answer = (await response.json()) as {
      id: string;
      sortOrder: number;
    }[];
    expect(answer.map(({ id, sortOrder }) => [id, sortOrder])).toEqual([
      ["standard", 1],
      ["gotcha-day", 2],
      ["holiday-mini", 3],
    ]);
    const { services } = await catalog();
    expect(
      [...services]
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map(({ id }) => id),
    ).toEqual(ids);
    expect(vi.mocked(revalidateTag).mock.calls).toEqual([
      [CATALOG_TAG, { expire: 0 }],
    ]);
  });

  it.each([
    ["no ids", {}],
    ["a missing service", { ids: ["standard", "gotcha-day"] }],
    ["an unknown id", { ids: ["standard", "gotcha-day", "puppy-party"] }],
  ])(
    "F-11 AC-023 an order with %s answers 400 invalid_order and writes nothing",
    async (_, body) => {
      const before = await catalog();
      const response = await orderRoute.PUT(request("PUT", body), noContext);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: "invalid_order",
        path: ["ids"],
      });
      expect(await catalog()).toEqual(before);
      expect(revalidateTag).not.toHaveBeenCalled();
    },
  );
});

describe("F-11 AC-023 saving the prices and delivery through the admin route", () => {
  it("F-11 AC-023 PUT saves the three settings, keeps the others and answers the settings", async () => {
    const { pricing } = await catalog();
    const response = await pricingRoute.PUT(request("PUT", prices), noContext);
    expect(response.status).toBe(200);
    const saved = {
      ...pricing,
      depositCents: 2500,
      extraPhotoCents: 1250,
      deliveryDays: 10,
      updatedAt: now,
    };
    expect(await response.json()).toEqual(saved);
    expect((await catalog()).pricing).toEqual(saved);
    expect(vi.mocked(revalidateTag).mock.calls).toEqual([
      [CATALOG_TAG, { expire: 0 }],
    ]);
  });

  it.each([
    ["an empty deposit", { deposit: "" }, "invalid_amount", ["depositCents"]],
    [
      "a deposit with a comma",
      { deposit: "1,000" },
      "invalid_amount",
      ["depositCents"],
    ],
    [
      "an extra photo price under $1.00",
      { extraPhoto: "0.5" },
      "below_minimum",
      ["extraPhotoCents"],
    ],
    [
      "a delivery time of 1.5 days",
      { deliveryDays: 1.5 },
      "invalid_days",
      ["deliveryDays"],
    ],
    [
      "delivery days as text",
      { deliveryDays: "10" },
      "invalid_days",
      ["deliveryDays"],
    ],
    [
      "a deposit above Holiday mini's discounted price",
      { deposit: "95.00" },
      "price_below_deposit",
      ["services", "holiday-mini", "priceCents"],
    ],
  ])(
    "F-11 AC-023 %s answers 400 with the code and path and saves nothing",
    async (_, change, code, path) => {
      const before = await catalog();
      const response = await pricingRoute.PUT(
        request("PUT", { ...prices, ...change }),
        noContext,
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: code, path });
      expect(await catalog()).toEqual(before);
      expect(revalidateTag).not.toHaveBeenCalled();
    },
  );
});
