import { describe, expect, it } from "vitest";
import {
  createCosmosBookingRepository as bookings,
  createCosmosEmailTemplateRepository as emailTemplates,
  createCosmosHolidayDateRepository as holidayDates,
  createCosmosPageTextRepository as pageTexts,
  createCosmosPayoutRepository as payouts,
  createCosmosPortfolioFilterListRepository as portfolioFilters,
  createCosmosPortfolioPhotoRepository as photos,
  createCosmosPricingSettingsRepository as pricingSettings,
  createCosmosReferralShareRepository as referralShares,
  createCosmosReferrerRepository as referrers,
  createCosmosServiceRepository as services,
  createCosmosStudioSettingsRepository as studioSettings,
  stored,
} from "../src/repositories/cosmos/documents";
import {
  COSMOS_CONTAINERS,
  CosmosContainerMapError,
  containerOf,
  type CosmosContainerSpec,
  type CosmosDatabase,
} from "../src/repositories/cosmos/sdk";
import * as samples from "./contracts/samples";

// A recording fake of the SDK's database: every call names its container; a
// point read answers the document set with `answer`, a batch always succeeds.
function recording(answer?: object) {
  const calls: unknown[] = [];
  const database: CosmosDatabase = {
    container: (container) => ({
      item: (id, partitionKey) => ({
        read: async () => {
          calls.push({ read: [container, id, partitionKey] });
          return { resource: answer && { ...answer, _etag: "e" } };
        },
        delete: async () => {
          calls.push({ delete: [container, id, partitionKey] });
        },
        replace: async () => {
          calls.push({ replace: [container, id, partitionKey] });
        },
      }),
      items: {
        query: (query, options) => ({
          fetchAll: async () => {
            calls.push({ query: [container, options?.partitionKey] });
            return { resources: [] };
          },
        }),
        upsert: async () => {
          calls.push({ upsert: container });
        },
        create: async () => {
          calls.push({ create: container });
        },
        batch: async (operations, partitionKey) => {
          calls.push({ batch: [container, partitionKey] });
          return {
            code: 200,
            result: operations.map(() => ({ statusCode: 200 })),
          };
        },
      },
    }),
  };
  return { database, calls };
}

const first = <T>(list: readonly T[]): T => {
  const [item] = list;
  if (item === undefined) throw new Error("no samples");
  return item;
};

describe("F-33 AC-001 the container map", () => {
  it("F-33 AC-001 lists exactly seven containers with their partition keys and types", () => {
    const entries = Object.values(COSMOS_CONTAINERS).map(
      ({ id, partitionKey, types }) => [id, partitionKey, [...types].sort()],
    );
    expect(entries).toEqual([
      ["content", "/type", ["emailTemplate", "pageText", "policyVersion"]],
      ["portfolio", "/id", ["portfolioFilters", "portfolioPhoto"]],
      ["services", "/type", ["service"]],
      [
        "bookings",
        "/type",
        [
          "booking",
          "gallery",
          "order",
          "payment",
          "photo",
          "release",
          "review",
          "signatureRequest",
        ],
      ],
      ["referrers", "/type", ["payout", "referralShare", "referrer"]],
      ["settings", "/type", ["pricingSettings", "studioSettings"]],
      ["holidays", "/type", ["holidayDate"]],
    ]);
    expect(Object.values(COSMOS_CONTAINERS).map(({ id }) => id)).not.toContain(
      "catalog",
    );
  });
});

describe("F-33 AC-002 every repository works in the container of its type", () => {
  const writes: [string, string, (db: CosmosDatabase) => Promise<unknown>][] = [
    ["services", "services", (db) => services(db).put(first(samples.services))],
    ["bookings", "bookings", (db) => bookings(db).put(first(samples.bookings))],
    [
      "referrers",
      "referrers",
      (db) => referrers(db).put(first(samples.referrers)),
    ],
    [
      "studioSettings",
      "settings",
      (db) => studioSettings(db).put(samples.studioSettings),
    ],
    [
      "pricingSettings",
      "settings",
      (db) => pricingSettings(db).put(samples.pricingSettings),
    ],
    [
      "holidayDates",
      "holidays",
      (db) => holidayDates(db).put(first(samples.holidayDates)),
    ],
    [
      "pageTexts",
      "content",
      (db) => pageTexts(db).put(first(samples.pageTexts)),
    ],
    [
      "emailTemplates",
      "content",
      (db) => emailTemplates(db).put(first(samples.emailTemplates)),
    ],
    [
      "photos",
      "portfolio",
      (db) => photos(db).put(first(samples.portfolioPhotos)),
    ],
    [
      "portfolioFilters",
      "portfolio",
      (db) => portfolioFilters(db).put(samples.portfolioFilters),
    ],
  ];
  it.each(writes)(
    "F-33 AC-002 writes the %s in %s",
    async (_name, container, write) => {
      const { database, calls } = recording();
      await write(database);
      expect(calls).toEqual([{ upsert: container }]);
    },
  );

  it("F-33 AC-002 appends shares and payouts in referrers", async () => {
    const { database, calls } = recording();
    await referralShares(database).append(first(samples.referralShares));
    await payouts(database).append(first(samples.payouts));
    expect(calls).toEqual([{ create: "referrers" }, { create: "referrers" }]);
  });
});

describe("F-33 AC-003 the type of a document names one container", () => {
  it("F-33 AC-003 gives each mapped type its container", () => {
    expect(containerOf("booking").id).toBe("bookings");
    expect(containerOf("policyVersion").id).toBe("content");
    expect(containerOf("portfolioFilters").id).toBe("portfolio");
  });

  it("F-33 AC-003 refuses an unmapped type with a typed error and writes nothing", async () => {
    const { database, calls } = recording();
    expect(() => containerOf("referredBooking")).toThrow(
      CosmosContainerMapError,
    );
    expect(() =>
      stored(database, "referredBooking", () => ({ ok: true, value: {} })),
    ).toThrow(
      expect.objectContaining({
        documentType: "referredBooking",
        reason: "unmapped",
      }),
    );
    expect(calls).toEqual([]);
  });

  it("F-33 AC-003 refuses a type held by two containers", () => {
    const twice: Record<string, CosmosContainerSpec> = {
      a: { id: "a", partitionKey: "/type", types: ["booking"] },
      b: { id: "b", partitionKey: "/type", types: ["booking"] },
    };
    expect(() => containerOf("booking", twice)).toThrow(
      expect.objectContaining({ reason: "ambiguous" }),
    );
  });

  it("F-33 AC-003 maps no type to two containers in the real map", () => {
    const types = Object.values(COSMOS_CONTAINERS).flatMap(
      ({ types: held }) => [...held],
    );
    expect(new Set(types).size).toBe(types.length);
  });
});

describe("F-33 AC-004 the batches stay in one partition", () => {
  it("F-33 AC-004 replaces the services in one batch in the service partition of services", async () => {
    const { database, calls } = recording();
    const result = await services(database).replaceAll([...samples.services]);
    expect(result.ok).toBe(true);
    expect(calls).toEqual([{ batch: ["services", "service"] }]);
  });
});

describe("F-33 AC-005 the holiday date and booking operations", () => {
  it("F-33 AC-005 replaces a holiday date conditionally in holidays", async () => {
    const holiday = first(samples.holidayDates);
    const { database, calls } = recording(holiday);
    const result = await holidayDates(database).putIfVersion(
      holiday,
      holiday.version,
    );
    expect(result.ok).toBe(true);
    expect(calls).toEqual([
      { read: ["holidays", holiday.id, "holidayDate"] },
      { replace: ["holidays", holiday.id, "holidayDate"] },
    ]);
  });

  it("F-33 AC-005 lists bookings by fingerprint and by referrer in bookings", async () => {
    const { database, calls } = recording();
    await bookings(database).listRecentByFingerprint("f", "2026-01-01");
    await bookings(database).listByReferrer("r");
    expect(calls).toEqual([
      { query: ["bookings", "booking"] },
      { query: ["bookings", "booking"] },
    ]);
  });
});
