import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  PRICING_SETTINGS_ID,
  type PricingSettingsDocument,
  type ServiceDocument,
} from "@wcs/core";
import {
  createContentChanges,
  createMemoryRepositories,
  type ChangeInput,
  type ContentChanges,
  type NewServiceInput,
  type Repositories,
} from "../src/index";

const seededAt = "2026-12-05T10:00:00.000Z";
const now = "2026-12-06T09:30:00.000Z";

const settings: PricingSettingsDocument = {
  ...DEFAULT_PRICING_SETTINGS,
  id: PRICING_SETTINGS_ID,
  type: "pricingSettings",
  updatedAt: seededAt,
};

/** The launch services: Holiday mini $100, Gotcha Day $175, Standard $200. */
const launch: readonly ServiceDocument[] = LAUNCH_SERVICES.map((service) => ({
  ...service,
  type: "service",
  updatedAt: seededAt,
}));

const stored = (id: string): ServiceDocument => {
  const service = launch.find((candidate) => candidate.id === id);
  if (!service) throw new Error(`a launch service ${id}`);
  return service;
};

/** A document as a change's input: without the fields the change sets. */
const without = <T extends object, K extends keyof T>(doc: T, ...keys: K[]) =>
  Object.fromEntries(
    Object.entries(doc).filter(([key]) => !keys.some((k) => k === key)),
  ) as Omit<T, K>;

const input = (id: string): ChangeInput<ServiceDocument> =>
  without(stored(id), "type", "updatedAt");

const pricingInput = without(settings, "id", "type", "updatedAt");

const puppy: NewServiceInput = {
  name: { en: "Puppy portrait", es: "Retrato de cachorro" },
  description: { en: "30 minutes.", es: "30 minutos." },
  sessionMinutes: 30,
  photoCount: 8,
  priceCents: 15000,
  availability: "any_date",
  active: true,
};

interface Setup {
  readonly services?: readonly ServiceDocument[];
  readonly pricing?: PricingSettingsDocument | null;
  readonly wrap?: (repositories: Repositories) => Repositories;
}

async function setup({
  services = launch,
  pricing = settings,
  wrap = (r) => r,
}: Setup = {}) {
  const memory = createMemoryRepositories();
  if (pricing !== null) await memory.pricingSettings.put(pricing);
  for (const service of services) await memory.services.put(service);
  const calls: (readonly string[])[] = [];
  const changes = createContentChanges(wrap(memory), (tags) => {
    calls.push(tags);
  });
  return { repositories: memory, changes, calls };
}

/** The catalog as stored, to show a refused change wrote nothing. */
async function snapshot(repositories: Repositories) {
  return Promise.all([
    repositories.services.list(),
    repositories.pricingSettings.get(),
  ]);
}

async function storedServices(repositories: Repositories) {
  const list = await repositories.services.list();
  if (!list.ok) throw new Error("services expected");
  return list.value;
}

type Change = (c: ContentChanges) => Promise<{ ok: boolean }>;

const allInactiveBut = (id: string) =>
  launch.map((service) => ({ ...service, active: service.id === id }));

const refusals: readonly [string, Setup, Change, object][] = [
  [
    "a change of a stored service's availability",
    {},
    (c) =>
      c.saveService({ ...input("gotcha-day"), availability: "holiday" }, now),
    { code: "availability_fixed", path: ["availability"] },
  ],
  [
    "a service priced below the deposit after the discount",
    {},
    (c) => c.saveService({ ...input("gotcha-day"), priceCents: 2000 }, now),
    { code: "price_below_deposit", path: ["priceCents"] },
  ],
  [
    "making the last active service inactive",
    { services: allInactiveBut("standard") },
    (c) =>
      c.saveService({ ...input("standard"), active: false, sortOrder: 3 }, now),
    { code: "last_active_service", path: ["services"] },
  ],
  [
    "a service with a fractional photo count",
    {},
    (c) => c.saveService({ ...input("standard"), photoCount: 1.5 }, now),
    { code: "invalid_count", path: ["photoCount"] },
  ],
  [
    "a service while the pricing settings are missing",
    { pricing: null },
    (c) => c.saveService(input("standard"), now),
    { code: "not_found" },
  ],
  [
    "a new service priced below the deposit",
    {},
    (c) => c.addService({ ...puppy, priceCents: 1500 }, now),
    { code: "price_below_deposit", path: ["priceCents"] },
  ],
  [
    "a new service with no name",
    {},
    (c) => c.addService({ ...puppy, name: { en: "", es: "" } }, now),
    { code: "invalid_text", path: ["name", "en"] },
  ],
  [
    "a new service with no availability",
    {},
    (c) =>
      // The field the add form leaves empty, as an untyped caller sends it.
      c.addService({ ...puppy, availability: undefined } as never, now),
    { path: ["availability"] },
  ],
  [
    "a new service while the pricing settings are missing",
    { pricing: null },
    (c) => c.addService(puppy, now),
    { code: "not_found" },
  ],
  [
    "an order missing a stored id",
    {},
    (c) => c.saveServiceOrder(["standard", "gotcha-day"], now),
    { code: "invalid_order", path: ["ids"] },
  ],
  [
    "an order with an unknown id",
    {},
    (c) =>
      c.saveServiceOrder(["standard", "gotcha-day", "holiday-mini", "x"], now),
    { code: "invalid_order", path: ["ids"] },
  ],
  [
    "an order with a repeated id",
    {},
    (c) => c.saveServiceOrder(["standard", "standard", "holiday-mini"], now),
    { code: "invalid_order", path: ["ids"] },
  ],
  [
    "a deposit above Holiday mini's price after the discount",
    {},
    (c) =>
      c.savePricesAndDelivery(
        { depositCents: 9500, extraPhotoCents: 1000, deliveryDays: 7 },
        now,
      ),
    {
      code: "price_below_deposit",
      path: ["services", "holiday-mini", "priceCents"],
    },
  ],
  [
    "a deposit above an inactive service's price after the discount",
    {
      services: launch.map((service) => ({
        ...service,
        active: service.id !== "holiday-mini",
      })),
    },
    (c) =>
      c.savePricesAndDelivery(
        { depositCents: 9500, extraPhotoCents: 1000, deliveryDays: 7 },
        now,
      ),
    {
      code: "price_below_deposit",
      path: ["services", "holiday-mini", "priceCents"],
    },
  ],
  [
    "a deposit above two prices, naming the first in sort order",
    {
      services: launch.map((service) => ({
        ...service,
        sortOrder: service.id === "gotcha-day" ? 0 : service.sortOrder,
      })),
    },
    (c) =>
      c.savePricesAndDelivery(
        { depositCents: 18500, extraPhotoCents: 1000, deliveryDays: 7 },
        now,
      ),
    {
      code: "price_below_deposit",
      path: ["services", "gotcha-day", "priceCents"],
    },
  ],
  [
    "a delivery time of zero days",
    {},
    (c) =>
      c.savePricesAndDelivery(
        { depositCents: 2000, extraPhotoCents: 1000, deliveryDays: 0 },
        now,
      ),
    { code: "invalid_days", path: ["deliveryDays"] },
  ],
  [
    "prices while the pricing settings are missing",
    { pricing: null },
    (c) =>
      c.savePricesAndDelivery(
        { depositCents: 2000, extraPhotoCents: 1000, deliveryDays: 7 },
        now,
      ),
    { code: "not_found" },
  ],
  [
    "pricing settings that fail the catalog check",
    {},
    (c) => {
      return c.savePricingSettings(
        { ...pricingInput, referralDiscountPercent: 90 },
        now,
      );
    },
    {
      code: "price_below_deposit",
      path: ["services", "holiday-mini", "priceCents"],
    },
  ],
];

describe("F-11 AC-022 refused catalog changes", () => {
  it.each(refusals)(
    "F-11 AC-011 AC-016 AC-022 refuses %s, writes nothing and revalidates nothing",
    async (_name, options, run, error) => {
      const { changes, repositories, calls } = await setup(options);
      const before = await snapshot(repositories);
      expect(await run(changes)).toMatchObject({ ok: false, error });
      expect(await snapshot(repositories)).toEqual(before);
      expect(calls).toEqual([]);
    },
  );

  it("F-11 AC-022 refuses a new service whose id was taken meanwhile", async () => {
    const { changes, repositories, calls } = await setup({
      // Another change writes `puppy-portrait` after the list was read.
      wrap: (memory) => ({
        ...memory,
        services: {
          ...memory.services,
          list: async () => {
            const list = await memory.services.list();
            await memory.services.put({
              ...stored("standard"),
              id: "puppy-portrait",
            });
            return list;
          },
        },
      }),
    });
    expect(await changes.addService(puppy, now)).toEqual({
      ok: false,
      error: { code: "service_id_taken", path: ["id"] },
    });
    const kept = await repositories.services.get("puppy-portrait");
    expect(kept.ok && kept.value?.name).toEqual(stored("standard").name);
    expect(calls).toEqual([]);
  });

  it.each<[string, Change]>([
    ["saving a service", (c) => c.saveService(input("standard"), now)],
    ["adding a service", (c) => c.addService(puppy, now)],
    [
      "saving the order",
      (c) =>
        c.saveServiceOrder(["standard", "gotcha-day", "holiday-mini"], now),
    ],
    [
      "saving the prices and delivery",
      (c) =>
        c.savePricesAndDelivery(
          { depositCents: 2500, extraPhotoCents: 1200, deliveryDays: 10 },
          now,
        ),
    ],
  ])(
    "F-11 AC-011 AC-016 AC-020 a throwing repository makes %s unavailable, with no revalidation",
    async (_name, run) => {
      const { changes, calls } = await setup({
        wrap: (memory) => ({
          ...memory,
          services: {
            ...memory.services,
            put: () => Promise.reject(new Error("down")),
            replaceAll: () => Promise.reject(new Error("down")),
          },
          pricingSettings: {
            ...memory.pricingSettings,
            put: () => Promise.reject(new Error("down")),
          },
        }),
      });
      expect(await run(changes)).toMatchObject({
        ok: false,
        error: { code: "unavailable" },
      });
      expect(calls).toEqual([]);
    },
  );
});

describe("F-11 AC-008 AC-022 save a service", () => {
  it("F-11 AC-008 stores the changed service with the caller's time and revalidates the catalog", async () => {
    const { changes, repositories, calls } = await setup();
    const changed = {
      ...input("gotcha-day"),
      name: { en: "Gotcha day!", es: "¡Día de adopción!" },
      sessionMinutes: 50,
      photoCount: 12,
      priceCents: 19000,
    };
    const result = await changes.saveService(changed, now);
    const expected = { ...changed, type: "service", updatedAt: now };
    expect(result).toEqual({ ok: true, value: expected });
    expect(await repositories.services.get("gotcha-day")).toEqual({
      ok: true,
      value: expected,
    });
    expect(calls).toEqual([["catalog"]]);
  });

  it("F-11 AC-008 makes a service inactive while another stays active", async () => {
    const { changes, repositories } = await setup();
    const result = await changes.saveService(
      { ...input("holiday-mini"), active: false },
      now,
    );
    expect(result).toMatchObject({ ok: true, value: { active: false } });
    const services = await storedServices(repositories);
    expect(services.map((s) => [s.id, s.active])).toEqual([
      ["holiday-mini", false],
      ["gotcha-day", true],
      ["standard", true],
    ]);
  });
});

describe("F-11 AC-013 AC-022 add a service", () => {
  it("F-11 AC-013 stores it last with the id made from its English name", async () => {
    const { changes, repositories, calls } = await setup();
    const result = await changes.addService(puppy, now);
    const expected = {
      ...puppy,
      id: "puppy-portrait",
      sortOrder: 4,
      type: "service",
      updatedAt: now,
    };
    expect(result).toEqual({ ok: true, value: expected });
    const services = await storedServices(repositories);
    expect(services.map((s) => s.id)).toEqual([
      "holiday-mini",
      "gotcha-day",
      "standard",
      "puppy-portrait",
    ]);
    expect(calls).toEqual([["catalog"]]);
  });

  it("F-11 AC-013 adds -2 to a name whose id is taken", async () => {
    const { changes } = await setup();
    const result = await changes.addService(
      { ...puppy, name: { en: "Standard", es: "Estándar" } },
      now,
    );
    expect(result).toMatchObject({ ok: true, value: { id: "standard-2" } });
  });

  it("F-11 AC-013 the first service of an empty catalog is sort order 1", async () => {
    const { changes } = await setup({ services: [] });
    const result = await changes.addService(puppy, now);
    expect(result).toMatchObject({ ok: true, value: { sortOrder: 1 } });
  });
});

describe("F-11 AC-016 AC-022 save the order", () => {
  it("F-11 AC-016 stores sort orders 1, 2, 3 in the given order and revalidates the catalog", async () => {
    const { changes, repositories, calls } = await setup({
      services: launch.map((service) => ({
        ...service,
        sortOrder: service.sortOrder * 10,
      })),
    });
    const result = await changes.saveServiceOrder(
      ["gotcha-day", "holiday-mini", "standard"],
      now,
    );
    expect(
      result.ok && result.value.map((s) => [s.id, s.sortOrder, s.updatedAt]),
    ).toEqual([
      ["gotcha-day", 1, now],
      ["holiday-mini", 2, now],
      ["standard", 3, now],
    ]);
    const services = await storedServices(repositories);
    expect(services.map((s) => [s.id, s.sortOrder])).toEqual([
      ["gotcha-day", 1],
      ["holiday-mini", 2],
      ["standard", 3],
    ]);
    expect(calls).toEqual([["catalog"]]);
  });

  it("F-11 AC-016 a failed order write stores no sort order and revalidates nothing", async () => {
    const { changes, repositories, calls } = await setup({
      wrap: (memory) => ({
        ...memory,
        services: {
          ...memory.services,
          replaceAll: async () => ({
            ok: false,
            error: { code: "unavailable", documentType: "service" },
          }),
        },
      }),
    });
    const before = await snapshot(repositories);
    expect(
      await changes.saveServiceOrder(
        ["standard", "gotcha-day", "holiday-mini"],
        now,
      ),
    ).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "service" },
    });
    expect(await snapshot(repositories)).toEqual(before);
    expect(calls).toEqual([]);
  });

  it("F-11 AC-016 writes only the services whose sort order changed", async () => {
    const { changes, repositories } = await setup();
    await changes.saveServiceOrder(
      ["gotcha-day", "holiday-mini", "standard"],
      now,
    );
    const services = await storedServices(repositories);
    expect(services.map((s) => [s.id, s.updatedAt])).toEqual([
      ["gotcha-day", now],
      ["holiday-mini", now],
      ["standard", seededAt],
    ]);
  });
});

describe("F-11 AC-018 AC-022 save the prices and delivery", () => {
  it("F-11 AC-018 stores the three values with every other setting as stored", async () => {
    const custom = { ...settings, restoringFeeCents: 2500, reopenDays: 21 };
    const { changes, repositories, calls } = await setup({ pricing: custom });
    const result = await changes.savePricesAndDelivery(
      { depositCents: 2500, extraPhotoCents: 1200, deliveryDays: 10 },
      now,
    );
    const expected = {
      ...custom,
      depositCents: 2500,
      extraPhotoCents: 1200,
      deliveryDays: 10,
      updatedAt: now,
    };
    expect(result).toEqual({ ok: true, value: expected });
    expect(await repositories.pricingSettings.get()).toEqual({
      ok: true,
      value: expected,
    });
    expect(calls).toEqual([["catalog"]]);
  });

  it("F-11 AC-022 accepts a deposit equal to the lowest price after the discount", async () => {
    const { changes } = await setup();
    const result = await changes.savePricesAndDelivery(
      { depositCents: 9000, extraPhotoCents: 1000, deliveryDays: 7 },
      now,
    );
    expect(result).toMatchObject({ ok: true, value: { depositCents: 9000 } });
  });

  it("F-11 AC-022 the pricing settings save before any service is stored", async () => {
    const { changes } = await setup({ services: [], pricing: null });
    expect(await changes.savePricingSettings(pricingInput, now)).toMatchObject({
      ok: true,
    });
  });
});
