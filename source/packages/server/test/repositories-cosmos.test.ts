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
} from "../src/repositories/cosmos/documents";
import type { CosmosDatabase } from "../src/repositories/cosmos/sdk";
import * as contracts from "./contracts/document-repositories";
import * as samples from "./contracts/samples";

// A fake of the SDK's database (no network): it stores documents per container
// and id, returns them with Cosmos DB's system properties, answers a query by
// its `@type` parameter, and records every call.
function fakeDatabase(failWith?: unknown) {
  const calls: unknown[] = [];
  const stored = new Map<string, { readonly type?: unknown }>();
  const returned = (document: object) => ({
    ...document,
    _rid: "r",
    _etag: "e",
    _ts: 1,
  });
  const fail = async () => {
    if (failWith !== undefined) throw failWith;
  };
  const database: CosmosDatabase = {
    container: (container) => ({
      item: (id, partitionKey) => ({
        read: async () => {
          calls.push({ read: [container, id, partitionKey] });
          await fail();
          const document = stored.get(`${container}/${id}`);
          return { resource: document && returned(document) };
        },
        delete: async () => {
          calls.push({ delete: [container, id, partitionKey] });
          await fail();
          if (!stored.delete(`${container}/${id}`)) {
            throw Object.assign(new Error("gone"), { code: 404 });
          }
        },
        replace: async (body, etag) => {
          calls.push({ replace: [container, id, partitionKey, etag] });
          await fail();
          if (!stored.has(`${container}/${id}`)) {
            throw Object.assign(new Error("gone"), { code: 404 });
          }
          if (etag !== "e") {
            throw Object.assign(new Error("moved"), { code: 412 });
          }
          stored.set(`${container}/${id}`, structuredClone(body));
        },
      }),
      items: {
        query: (query, options) => ({
          fetchAll: async () => {
            calls.push({ query: [container, query, options] });
            await fail();
            const matches = (doc: object) =>
              query.parameters.every(({ name, value }) => {
                const field = name.slice(1);
                if (field === "since") {
                  return (doc as { createdAt: string }).createdAt >= value;
                }
                if (field === "referrerId" && !("referrerId" in doc)) {
                  return (
                    (doc as { referral?: { referrerId?: string } }).referral
                      ?.referrerId === value
                  );
                }
                return (doc as Record<string, unknown>)[field] === value;
              });
            const resources = [...stored]
              .filter(
                ([key, doc]) => key.startsWith(`${container}/`) && matches(doc),
              )
              .map(([, document]) => returned(document));
            return { resources };
          },
        }),
        upsert: async (body) => {
          calls.push({ upsert: container });
          await fail();
          const { id } = body as { readonly id?: unknown };
          stored.set(`${container}/${String(id)}`, structuredClone(body));
          return {};
        },
        create: async (body) => {
          calls.push({ create: container });
          await fail();
          const key = `${container}/${String((body as { id?: unknown }).id)}`;
          if (stored.has(key)) {
            throw Object.assign(new Error("conflict"), { code: 409 });
          }
          stored.set(key, structuredClone(body));
          return {};
        },
        // Only the services write a batch (F-11 D6): every Replace or none.
        batch: async (operations, partitionKey) => {
          calls.push({ batch: [container, partitionKey] });
          await fail();
          const keys = operations.map(({ id }) => `${container}/${id}`);
          if (!keys.every((key) => stored.has(key))) return { code: 404 };
          operations.forEach(({ resourceBody }, index) => {
            stored.set(keys[index] ?? "", structuredClone(resourceBody));
          });
          return { code: 200, result: keys.map(() => ({ statusCode: 200 })) };
        },
      },
    }),
  };
  return { database, calls };
}

const on =
  <Repository>(make: (database: CosmosDatabase) => Repository) =>
  () =>
    make(fakeDatabase().database);

// The fake returns Cosmos DB's system properties, so a document read back
// equal also shows they are dropped before the strict `core` check.
describe("F-07 AC-005 F-33 AC-006 Cosmos DB repositories pass the contract suites on a fake container", () => {
  contracts.studioSettingsContract(on(studioSettings));
  contracts.pageTextContract(on(pageTexts));
  contracts.serviceContract(on(services));
  contracts.pricingSettingsContract(on(pricingSettings));
  contracts.portfolioPhotoContract(on(photos));
  contracts.portfolioFilterListContract(on(portfolioFilters));
  contracts.holidayDateContract(on(holidayDates));
  contracts.holidayDateVersionContract(on(holidayDates));
  contracts.bookingContract(on(bookings));
  contracts.emailTemplateContract(on(emailTemplates));
  contracts.referrerContract(on(referrers));
  contracts.referralShareContract(on(referralShares));
  contracts.payoutContract(on(payouts));
});

describe("F-10 AC-029 the Cosmos DB photo delete", () => {
  it("F-10 AC-029 sends a point delete by id in the portfolio container", async () => {
    const { database, calls } = fakeDatabase();
    await photos(database).delete("p");
    expect(calls).toEqual([{ delete: ["portfolio", "p", "p"] }]);
  });

  it("F-10 AC-029 reports a failed delete as unavailable without its detail", async () => {
    const { database } = fakeDatabase(new Error("secret detail"));
    expect(await photos(database).delete("p")).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "portfolioPhoto" },
    });
  });
});

describe("F-13 AC-002 the Cosmos DB referral repositories", () => {
  const [referrer] = samples.referrers;
  const [share] = samples.referralShares;
  const [payout] = samples.payouts;
  if (!referrer || !share || !payout) throw new Error("no samples");

  it("F-13 AC-002 stores referrers in the referrer partition of referrers", async () => {
    const { database, calls } = fakeDatabase();
    await referrers(database).put(referrer);
    await referrers(database).get(referrer.id);
    expect(calls).toEqual([
      { upsert: "referrers" },
      { read: ["referrers", referrer.id, "referrer"] },
    ]);
  });

  it("F-13 AC-002 appends a share or a payout with a create, never an upsert", async () => {
    const { database, calls } = fakeDatabase();
    await referralShares(database).append(share);
    await payouts(database).append(payout);
    expect(calls).toEqual([{ create: "referrers" }, { create: "referrers" }]);
  });

  it("F-13 AC-002 lists a referrer's payouts by a parameterised query in the payout partition", async () => {
    const { database, calls } = fakeDatabase();
    await payouts(database).listByReferrer("r-1");
    const query = {
      query:
        "SELECT * FROM c WHERE c.type = @type AND c.referrerId = @referrerId",
      parameters: [
        { name: "@type", value: "payout" },
        { name: "@referrerId", value: "r-1" },
      ],
    };
    expect(calls).toEqual([
      { query: ["referrers", query, { partitionKey: "payout" }] },
    ]);
  });

  it("F-13 AC-002 reads a stored referral document that fails its schema as invalid_document", async () => {
    const { database } = fakeDatabase();
    await database
      .container("referrers")
      .items.upsert({ ...payout, updatedAt: "not a time" });
    expect(await payouts(database).listByReferrer(payout.referrerId)).toEqual({
      ok: false,
      error: { code: "invalid_document", documentType: "payout" },
    });
  });

  it("F-13 AC-002 maps an SDK error in an append or a list to unavailable without its detail", async () => {
    const down = fakeDatabase(new Error("secret detail")).database;
    const results = [
      await referralShares(down).append(share),
      await payouts(down).listByReferrer("r-1"),
      await referrers(down).list(),
    ];
    expect(results).toEqual([
      {
        ok: false,
        error: { code: "unavailable", documentType: "referralShare" },
      },
      { ok: false, error: { code: "unavailable", documentType: "payout" } },
      { ok: false, error: { code: "unavailable", documentType: "referrer" } },
    ]);
  });
});

const [service] = samples.services;
const [photo] = samples.portfolioPhotos;
const [holiday] = samples.holidayDates;
if (service === undefined || photo === undefined || holiday === undefined)
  throw new Error("no samples");

type Read = (database: CosmosDatabase) => Promise<unknown>;

// A stored document per type, with the id read below and a broken field.
const broken: Record<string, object> = {
  studioSettings: samples.studioSettings,
  pageText: { ...samples.pageTexts[0], id: "faq" },
  service: { ...service, id: "s" },
  pricingSettings: samples.pricingSettings,
  portfolioPhoto: { ...photo, id: "p" },
  portfolioFilters: samples.portfolioFilters,
  holidayDate: { ...holiday, id: "h" },
};
async function storeBroken(
  database: CosmosDatabase,
  type: string,
  container: string,
) {
  const document = { ...broken[type], updatedAt: "not a time" };
  await database.container(container).items.upsert(document);
}

describe("F-07 AC-007 Cosmos DB repositories", () => {
  // Type; F-33 container, id and partition key value of the point read; the read.
  it.each<[string, string, Read]>([
    [
      "studioSettings",
      "settings|studioSettings|studioSettings",
      (db) => studioSettings(db).get(),
    ],
    ["pageText", "content|faq|pageText", (db) => pageTexts(db).get("faq")],
    ["service", "services|s|service", (db) => services(db).get("s")],
    [
      "pricingSettings",
      "settings|pricingSettings|pricingSettings",
      (db) => pricingSettings(db).get(),
    ],
    [
      "portfolioFilters",
      "portfolio|portfolioFilters|portfolioFilters",
      (db) => portfolioFilters(db).get(),
    ],
    ["portfolioPhoto", "portfolio|p|p", (db) => photos(db).get("p")],
    [
      "holidayDate",
      "holidays|h|holidayDate",
      (db) => holidayDates(db).get("h"),
    ],
  ])(
    "F-07 AC-007 reads a %s by a point read in its F-33 container and partition, checked by its core schema",
    async (documentType, layout, get) => {
      const fake = fakeDatabase();
      const read = layout.split("|");
      expect(await get(fake.database)).toEqual({ ok: true, value: null });
      expect(fake.calls).toEqual([{ read }]);
      await storeBroken(fake.database, documentType, read[0] ?? "");
      const invalid = { code: "invalid_document", documentType };
      expect(await get(fake.database)).toEqual({ ok: false, error: invalid });
    },
  );

  // Type, F-33 container, the list, and its partition (none: across partitions).
  it.each<[string, string, Read, string?]>([
    ["pageText", "content", (db) => pageTexts(db).list(), "pageText"],
    ["service", "services", (db) => services(db).list(), "service"],
    ["portfolioPhoto", "portfolio", (db) => photos(db).list()],
    ["holidayDate", "holidays", (db) => holidayDates(db).list(), "holidayDate"],
  ])(
    "F-07 AC-007 lists %s documents by a parameterised query, checked by their core schema",
    async (documentType, container, list, partitionKey) => {
      const fake = fakeDatabase();
      expect(await list(fake.database)).toEqual({ ok: true, value: [] });
      const query = {
        query: "SELECT * FROM c WHERE c.type = @type",
        parameters: [{ name: "@type", value: documentType }],
      };
      const options = partitionKey === undefined ? {} : { partitionKey };
      expect(fake.calls).toEqual([{ query: [container, query, options] }]);
      await storeBroken(fake.database, documentType, container);
      const invalid = { code: "invalid_document", documentType };
      expect(await list(fake.database)).toEqual({ ok: false, error: invalid });
    },
  );

  it("F-07 AC-007 reads a document the SDK reports as 404 as not found", async () => {
    const database = fakeDatabase({ code: 404 }).database;
    const found = await services(database).get("s");
    expect(found).toEqual({ ok: true, value: null });
  });

  it.each<[string, string, Read]>([
    ["a point read", "studioSettings", (db) => studioSettings(db).get()],
    ["a query", "portfolioPhoto", (db) => photos(db).list()],
    ["a list", "holidayDate", (db) => holidayDates(db).list()],
    ["a write", "service", (db) => services(db).put(service)],
    ["a batch", "service", (db) => services(db).replaceAll([service])],
  ])(
    "F-07 AC-007 maps an SDK error in %s to unavailable",
    async (_name, documentType, run) => {
      const error = Object.assign(new Error("detail"), { code: 503 });
      const result = await run(fakeDatabase(error).database);
      const unavailable = { code: "unavailable", documentType };
      expect(result).toEqual({ ok: false, error: unavailable });
      expect(JSON.stringify(result)).not.toContain("detail");
    },
  );
});

describe("F-09 AC-004 the Cosmos DB email template repository", () => {
  const [template] = samples.emailTemplates;
  if (template === undefined) throw new Error("no samples");

  it("F-09 AC-004 stores a template in the emailTemplate partition of content, keyed by its message key", async () => {
    const { database, calls } = fakeDatabase();
    await emailTemplates(database).put(template);
    await emailTemplates(database).get(template.key);
    expect(calls).toEqual([
      { upsert: "content" },
      { read: ["content", template.key, "emailTemplate"] },
    ]);
  });

  it("F-09 AC-004 reads a stored template that fails its schema as invalid_document", async () => {
    const { database } = fakeDatabase();
    await database
      .container("content")
      .items.upsert({ ...template, updatedAt: "not a time" });
    const invalid = { code: "invalid_document", documentType: "emailTemplate" };
    expect(await emailTemplates(database).get(template.key)).toEqual({
      ok: false,
      error: invalid,
    });
    expect(await emailTemplates(database).list()).toEqual({
      ok: false,
      error: invalid,
    });
  });

  it("F-09 AC-004 maps an SDK error to unavailable without its detail", async () => {
    const down = fakeDatabase(new Error("secret detail")).database;
    const result = await emailTemplates(down).list();
    expect(result).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "emailTemplate" },
    });
    expect(JSON.stringify(result)).not.toContain("secret detail");
  });
});

describe("F-12 AC-002 the Cosmos DB holiday date delete", () => {
  it("F-12 AC-002 sends a point delete by id in the holidayDate partition of holidays", async () => {
    const { database, calls } = fakeDatabase();
    await holidayDates(database).delete("h");
    expect(calls).toEqual([{ delete: ["holidays", "h", "holidayDate"] }]);
  });

  it("F-12 AC-002 reports a failed delete as unavailable without its detail", async () => {
    const { database } = fakeDatabase(new Error("secret detail"));
    expect(await holidayDates(database).delete("h")).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "holidayDate" },
    });
  });
});

describe("F-11 AC-016 AC-022 Cosmos DB service order", () => {
  it("F-11 AC-022 replaces the services in one batch in the service partition of services", async () => {
    const fake = fakeDatabase();
    const repository = services(fake.database);
    for (const document of samples.services) await repository.put(document);
    fake.calls.length = 0;
    const moved = samples.services.map((document, index) => ({
      ...document,
      sortOrder: samples.services.length - index,
    }));
    expect(await repository.replaceAll(moved)).toEqual({
      ok: true,
      value: moved,
    });
    expect(fake.calls).toEqual([{ batch: ["services", "service"] }]);
    expect(await repository.list()).toEqual({
      ok: true,
      value: [...moved].reverse(),
    });
  });

  it("F-11 AC-016 a batch the service answers as failed writes nothing and is unavailable", async () => {
    const fake = fakeDatabase();
    const repository = services(fake.database);
    for (const document of samples.services) await repository.put(document);
    const [first] = samples.services;
    if (first === undefined) throw new Error("no samples");
    const result = await repository.replaceAll([
      { ...first, sortOrder: 9 },
      { ...first, id: "service-missing" },
    ]);
    expect(result).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "service" },
    });
    expect(await repository.list()).toEqual({
      ok: true,
      value: samples.services,
    });
  });

  it("F-11 AC-016 writes no batch for an empty list", async () => {
    const fake = fakeDatabase();
    expect(await services(fake.database).replaceAll([])).toEqual({
      ok: true,
      value: [],
    });
    expect(fake.calls).toEqual([]);
  });
});

describe("F-14 AC-031 the Cosmos DB conditional write of a holiday date", () => {
  it("F-14 AC-031 replaces with the etag it read, in the holidayDate partition of holidays", async () => {
    const { database, calls } = fakeDatabase();
    await holidayDates(database).put(holiday);
    await holidayDates(database).putIfVersion(holiday, holiday.version);
    expect(calls.slice(1)).toEqual([
      { read: ["holidays", holiday.id, "holidayDate"] },
      { replace: ["holidays", holiday.id, "holidayDate", "e"] },
    ]);
  });

  it("F-14 AC-031 refuses as a conflict when the document changes between the read and the replace", async () => {
    const { database } = fakeDatabase();
    await holidayDates(database).put(holiday);
    const racing: CosmosDatabase = {
      container: (id) => {
        const container = database.container(id);
        return {
          ...container,
          item: (itemId, partitionKey) => ({
            ...container.item(itemId, partitionKey),
            replace: (body) =>
              container.item(itemId, partitionKey).replace(body, "stale"),
          }),
        };
      },
    };
    expect(await holidayDates(racing).putIfVersion(holiday, 0)).toEqual({
      ok: false,
      error: { code: "conflict", documentType: "holidayDate" },
    });
  });

  it("F-14 AC-031 maps an SDK error to unavailable without its detail", async () => {
    const error = Object.assign(new Error("detail"), { code: 503 });
    const result = await holidayDates(
      fakeDatabase(error).database,
    ).putIfVersion(holiday, 0);
    expect(result).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "holidayDate" },
    });
    expect(JSON.stringify(result)).not.toContain("detail");
  });
});
