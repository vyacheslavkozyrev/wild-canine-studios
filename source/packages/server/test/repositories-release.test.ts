import { describe, expect, it } from "vitest";
import {
  createCosmosReleaseRepository as releases,
  createCosmosSignatureRequestRepository as signatureRequests,
} from "../src/repositories/cosmos/documents";
import {
  createMemoryReleaseRepository,
  createMemoryRepositories,
  createMemorySignatureRequestRepository,
} from "../src/index";
import type { CosmosDatabase } from "../src/repositories/cosmos/sdk";
import {
  releaseContract,
  signatureRequestContract,
} from "./contracts/release-repositories";
import * as samples from "./contracts/samples";

describe("F-15 in-memory release repositories", () => {
  releaseContract(createMemoryReleaseRepository);
  signatureRequestContract(createMemorySignatureRequestRepository);

  it("F-15 AC-039 the set of repositories holds both", () => {
    const repositories = createMemoryRepositories();
    expect(typeof repositories.releases.get).toBe("function");
    expect(typeof repositories.signatureRequests.putIfPending).toBe("function");
  });
});

// A fake of the SDK's database: documents per container and id, with etags,
// queries answered by their parameters, and a failure on demand.
function fakeDatabase(failWith?: unknown) {
  const calls: { container: string; operation: string }[] = [];
  const stored = new Map<string, object>();
  // Every write moves the etag of its document, as Cosmos DB does.
  const writes = new Map<string, number>();
  const etagOf = (key: string) => `e${writes.get(key) ?? 0}`;
  const write = (key: string, body: object) => {
    stored.set(key, structuredClone(body));
    writes.set(key, (writes.get(key) ?? 0) + 1);
  };
  const fail = () => {
    if (failWith !== undefined) throw failWith;
  };
  const database: CosmosDatabase = {
    container: (container) => ({
      item: (id) => ({
        read: async () => {
          calls.push({ container, operation: "read" });
          fail();
          const document = stored.get(`${container}/${id}`);
          return {
            resource: document && {
              ...document,
              _etag: etagOf(`${container}/${id}`),
              _ts: 1,
            },
          };
        },
        delete: async () => {
          calls.push({ container, operation: "delete" });
          fail();
          if (!stored.delete(`${container}/${id}`)) {
            throw Object.assign(new Error("gone"), { code: 404 });
          }
        },
        replace: async (body, etag) => {
          calls.push({ container, operation: "replace" });
          fail();
          if (etag !== etagOf(`${container}/${id}`)) {
            throw Object.assign(new Error("moved"), { code: 412 });
          }
          write(`${container}/${id}`, body);
        },
      }),
      items: {
        query: (query) => ({
          fetchAll: async () => {
            calls.push({ container, operation: "query" });
            fail();
            const resources = [...stored]
              .filter(
                ([key, doc]) =>
                  key.startsWith(`${container}/`) &&
                  query.parameters.every(
                    ({ name, value }) =>
                      (doc as Record<string, unknown>)[name.slice(1)] === value,
                  ),
              )
              .map(([key, doc]) => ({ ...doc, _etag: etagOf(key), _ts: 1 }));
            return { resources };
          },
        }),
        upsert: async (body) => {
          calls.push({ container, operation: "upsert" });
          fail();
          const { id } = body as { id: string };
          write(`${container}/${id}`, body);
          return {};
        },
        create: async () => ({}),
        batch: async () => ({ code: 200, result: [] }),
      },
    }),
  };
  return { database, calls };
}

const on =
  <Repository>(make: (database: CosmosDatabase) => Repository) =>
  () =>
    make(fakeDatabase().database);

describe("F-15 Cosmos DB release repositories on a fake container", () => {
  releaseContract(on(releases));
  signatureRequestContract(on(signatureRequests));

  it("F-15 AC-022 reads and writes only in the bookings container", async () => {
    const { database, calls } = fakeDatabase();
    const [request] = samples.signatureRequests;
    const [release] = samples.releases;
    if (request === undefined || release === undefined) throw new Error("none");
    await signatureRequests(database).put(request);
    await signatureRequests(database).putIfPending({
      ...request,
      status: "signed",
      releaseId: "r",
    });
    await releases(database).put(release);
    expect(new Set(calls.map(({ container }) => container))).toEqual(
      new Set(["bookings"]),
    );
  });

  it("F-15 AC-022 reports a failed conditional write as unavailable without its detail", async () => {
    const { database } = fakeDatabase(new Error("secret detail"));
    const [request] = samples.signatureRequests;
    if (request === undefined) throw new Error("none");
    const result = await signatureRequests(database).putIfPending({
      ...request,
      status: "signed",
      releaseId: "r",
    });
    expect(result).toEqual({
      ok: false,
      error: { code: "unavailable", documentType: "signatureRequest" },
    });
  });

  it("F-15 AC-011 reads a stored release that fails its schema as invalid_document", async () => {
    const { database } = fakeDatabase();
    const [release] = samples.releases;
    if (release === undefined) throw new Error("none");
    const repository = releases(database);
    await repository.put({ ...release, choice: "nonsense" } as never);
    expect(await repository.get(release.id)).toEqual({
      ok: false,
      error: { code: "invalid_document", documentType: "release" },
    });
  });
});
