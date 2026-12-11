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
// every replaced document exists; a point delete; every call recorded.
function fakeDatabase(
  batchFails?: () => Promise<CosmosBatchResponse>,
  deleteFails?: Error,
) {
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
        delete: async () => {
          calls.push({ delete: [container, id, partitionKey] });
          if (deleteFails !== undefined) throw deleteFails;
          stored.delete(`${container}/${id}`);
          return {};
        },
        replace: async () => ({}),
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
        create: async () => ({}),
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
async function withDraft(
  batchFails?: () => Promise<CosmosBatchResponse>,
  deleteFails?: Error,
) {
  const fake = fakeDatabase(batchFails, deleteFails);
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

  it("F-07 AC-005 F-33 AC-004 publishes by one transactional batch replacing the draft and the previous version", async () => {
    const { repository, calls } = await withDraft();
    const result = await repository.publish(
      "booking",
      "v0.2",
      "pending",
      published,
    );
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
      const result = await repository.publish(
        "booking",
        "v0.2",
        "pending",
        published,
      );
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
    const refused = await repository.publish(
      "booking",
      "v0.2",
      "pending",
      published,
    );
    expect(refused).toEqual({ ok: false, error: invalid });
  });
});

describe("F-08 Cosmos DB policy version repository", () => {
  const unavailable = { code: "unavailable", documentType: "policyVersion" };

  it("F-08 AC-041 deletes a draft by a point delete in the policyVersion partition of content", async () => {
    const { repository, calls } = await withDraft();
    const result = await repository.deleteDraft("booking", "v0.2");
    expect(result).toMatchObject({ ok: true, value: { id: "booking-v0.2" } });
    const deletes = calls.filter((call) => "delete" in (call as object));
    expect(deletes).toEqual([
      { delete: ["content", "booking-v0.2", "policyVersion"] },
    ]);
    expect(calls).not.toContainEqual({ upsert: "content" });
  });

  it.each([
    ["not_a_draft", "v0.1"],
    ["not_found", "v0.9"],
  ])(
    "F-08 AC-036 a discard refused with %s sends no delete",
    async (code, version) => {
      const { repository, calls } = await withDraft();
      expect(await repository.deleteDraft("booking", version)).toMatchObject({
        ok: false,
        error: { code },
      });
      expect(calls.some((call) => "delete" in (call as object))).toBe(false);
    },
  );

  it("F-08 AC-041 reports a failed delete as unavailable without its detail", async () => {
    const { repository } = await withDraft(undefined, new Error("detail"));
    const before = await repository.list("booking");
    const result = await repository.deleteDraft("booking", "v0.2");
    expect(result).toEqual({ ok: false, error: unavailable });
    expect(JSON.stringify(result)).not.toContain("detail");
    expect(await repository.list("booking")).toEqual(before);
  });

  it("F-08 AC-041 refuses to discard when a stored version fails its core schema", async () => {
    const { repository, stored, calls } = await withDraft();
    const broken = { ...stored.get("content/booking-v0.1"), status: "old" };
    stored.set("content/booking-v0.1", broken);
    expect(await repository.deleteDraft("booking", "v0.2")).toEqual({
      ok: false,
      error: { code: "invalid_document", documentType: "policyVersion" },
    });
    expect(calls.some((call) => "delete" in (call as object))).toBe(false);
  });

  it("F-08 AC-041 publishes with the legal review chosen, not the draft's", async () => {
    const { repository, calls } = await withDraft();
    const result = await repository.publish(
      "booking",
      "v0.2",
      "reviewed",
      published,
    );
    if (!result.ok) throw new Error("publish refused");
    expect(result.value.published.legalReview).toBe("reviewed");
    const batches = calls.filter((call) => "batch" in (call as object));
    expect(JSON.stringify(batches)).toContain('"legalReview":"reviewed"');
  });
});
