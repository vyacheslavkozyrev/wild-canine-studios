import { describe, expect, it } from "vitest";
import type { PolicyDraftInput } from "@wcs/core";
import { createCosmosPolicyVersionRepository as policies } from "../src/repositories/cosmos/policy-versions";
import type {
  CosmosBatchResponse,
  CosmosDatabase,
} from "../src/repositories/cosmos/sdk";
import { policyVersionContract } from "./contracts/policy-versions";

// A fake of the SDK's database (no network): documents per container and id,
// returned with Cosmos DB's system properties; a query answered by matching
// each `@name` parameter to the document's `name`; a batch applied only when
// every replaced document exists; every call recorded.
function fakeDatabase(batchFails?: () => Promise<CosmosBatchResponse>) {
  const calls: unknown[] = [];
  const stored = new Map<string, Record<string, unknown>>();
  const returned = (document: object) => ({ ...document, _etag: "e", _ts: 1 });
  const database: CosmosDatabase = {
    container: (container) => ({
      item: (id, partitionKey) => ({
        read: async () => {
          calls.push({ read: [container, id, partitionKey] });
          const document = stored.get(`${container}/${id}`);
          return { resource: document && returned(document) };
        },
      }),
      items: {
        query: (query, options) => ({
          fetchAll: async () => {
            calls.push({ query: [container, query, options] });
            const resources = [...stored]
              .filter(([key]) => key.startsWith(`${container}/`))
              .filter(([, document]) =>
                query.parameters.every(
                  ({ name, value }) => document[name.slice(1)] === value,
                ),
              )
              .map(([, document]) => returned(document));
            return { resources };
          },
        }),
        upsert: async (body) => {
          calls.push({ upsert: container });
          const document = structuredClone(body) as Record<string, unknown>;
          stored.set(`${container}/${String(document.id)}`, document);
          return {};
        },
        batch: async (operations, partitionKey) => {
          calls.push({ batch: [container, operations, partitionKey] });
          if (batchFails !== undefined) return batchFails();
          const keys = operations.map(({ id }) => `${container}/${id}`);
          if (!keys.every((key) => stored.has(key))) return { code: 404 };
          operations.forEach(({ resourceBody }, index) => {
            const document = structuredClone(resourceBody);
            stored.set(keys[index] ?? "", document as Record<string, unknown>);
          });
          return { code: 200, result: keys.map(() => ({ statusCode: 200 })) };
        },
      },
    }),
  };
  return { database, calls, stored };
}

const created = "2026-12-05T10:00:00.000Z";
const published = "2026-12-06T10:00:00.000Z";
const draft = (version: string): PolicyDraftInput => ({
  policyId: "booking",
  version,
  legalReview: "pending",
  title: { en: "Booking policy", es: "Política de reservas" },
  body: { en: "Sample text.", es: "Texto de ejemplo." },
});

/** A repository on a fake holding `v0.1` published and `v0.2` as a draft. */
async function withDraft(batchFails?: () => Promise<CosmosBatchResponse>) {
  const fake = fakeDatabase(batchFails);
  const repository = policies(fake.database);
  await repository.createDraft(draft("v0.1"), created);
  fake.stored.set("content/booking-v0.1", {
    ...fake.stored.get("content/booking-v0.1"),
    status: "published",
    publishedAt: created,
  });
  await repository.createDraft(draft("v0.2"), created);
  fake.calls.length = 0;
  return { ...fake, repository };
}

describe("F-07 AC-005 Cosmos DB policy version repository passes the contract suite on a fake container", () => {
  policyVersionContract(() => policies(fakeDatabase().database));
});

describe("F-07 AC-007 Cosmos DB policy version repository", () => {
  it("F-07 AC-007 lists a policy's versions by a parameterised query in the policyVersion partition", async () => {
    const fake = fakeDatabase();
    expect(await policies(fake.database).list("privacy")).toEqual({
      ok: true,
      value: [],
    });
    const query = {
      query: "SELECT * FROM c WHERE c.type = @type AND c.policyId = @policyId",
      parameters: [
        { name: "@type", value: "policyVersion" },
        { name: "@policyId", value: "privacy" },
      ],
    };
    const options = { partitionKey: "policyVersion" };
    expect(fake.calls).toEqual([{ query: ["content", query, options] }]);
  });

  it("F-07 AC-007 reads a version by a point read in the policyVersion partition", async () => {
    const fake = fakeDatabase();
    await policies(fake.database).get("booking", "v0.1");
    const read = ["content", "booking-v0.1", "policyVersion"];
    expect(fake.calls).toEqual([{ read }]);
  });

  it("F-07 AC-005 publishes by one transactional batch replacing the draft and the previous version", async () => {
    const { repository, calls } = await withDraft();
    const result = await repository.publish("booking", "v0.2", published);
    if (!result.ok) throw new Error("publish refused");
    const batches = calls.filter((call) => "batch" in (call as object));
    const operations = [result.value.published, result.value.retired].map(
      (document) => ({
        operationType: "Replace",
        id: document?.id,
        resourceBody: document,
      }),
    );
    expect(batches).toEqual([
      { batch: ["content", operations, "policyVersion"] },
    ]);
    expect(calls).not.toContainEqual({ upsert: "content" });
  });

  it.each<[string, () => Promise<CosmosBatchResponse>]>([
    [
      "thrown",
      async () => {
        throw new Error("detail");
      },
    ],
    ["returned with a failed status", async () => ({ code: 409 })],
    ["returned without operation results", async () => ({ code: 200 })],
    [
      "returned with a failed operation",
      async () => ({ result: [{ statusCode: 409 }, { statusCode: 424 }] }),
    ],
  ])(
    "F-07 AC-007 reports a batch failure %s as unavailable and assumes nothing written",
    async (_name, batchFails) => {
      const { repository } = await withDraft(batchFails);
      const before = await repository.list("booking");
      const result = await repository.publish("booking", "v0.2", published);
      const unavailable = {
        code: "unavailable",
        documentType: "policyVersion",
      };
      expect(result).toEqual({ ok: false, error: unavailable });
      expect(JSON.stringify(result)).not.toContain("detail");
      expect(await repository.list("booking")).toEqual(before);
    },
  );

  it("F-07 AC-007 refuses a stored version that fails its core schema as invalid_document", async () => {
    const { repository, stored } = await withDraft();
    const broken = { ...stored.get("content/booking-v0.2"), status: "old" };
    stored.set("content/booking-v0.2", broken);
    const invalid = { code: "invalid_document", documentType: "policyVersion" };
    expect(await repository.list("booking")).toEqual({
      ok: false,
      error: invalid,
    });
    expect(await repository.get("booking", "v0.2")).toEqual({
      ok: false,
      error: invalid,
    });
    const refused = await repository.publish("booking", "v0.2", published);
    expect(refused).toEqual({ ok: false, error: invalid });
  });
});
