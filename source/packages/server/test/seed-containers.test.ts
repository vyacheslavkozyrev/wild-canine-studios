import { describe, expect, it, vi } from "vitest";

type Doc = Record<string, unknown> & { id: string };

const fake = vi.hoisted(() => ({
  containers: new Map<string, { paths: string[]; docs: Map<string, Doc> }>(),
  created: [] as string[],
  etag: 0,
}));

vi.mock("@azure/cosmos", async (importOriginal) => {
  const original = await importOriginal<typeof import("@azure/cosmos")>();
  const notFound = () => Object.assign(new Error("not found"), { code: 404 });
  const conflict = () => Object.assign(new Error("conflict"), { code: 409 });
  const holder = (id: string) => {
    const found = fake.containers.get(id);
    if (found === undefined) throw notFound();
    return found.docs;
  };
  const stamp = (body: object): Doc => {
    fake.etag += 1;
    return { ...(body as Doc), _etag: `e${fake.etag}` };
  };
  class FakeCosmosClient {
    databases = {
      createIfNotExists: async () => ({
        database: {
          containers: {
            createIfNotExists: async (body: {
              id: string;
              partitionKey: { paths: string[] };
            }) => {
              if (!fake.containers.has(body.id)) {
                fake.created.push(body.id);
                fake.containers.set(body.id, {
                  paths: body.partitionKey.paths,
                  docs: new Map(),
                });
              }
            },
          },
        },
      }),
    };
    database() {
      return {
        container: (name: string) => ({
          item: (id: string) => ({
            read: async () => ({ resource: holder(name).get(id) }),
            delete: async () => {
              holder(name).delete(id);
            },
            replace: async (body: object) => {
              holder(name).set(id, stamp(body));
            },
          }),
          items: {
            query: (query: {
              parameters: { name: string; value: string }[];
            }) => ({
              fetchAll: async () => ({
                resources: [...holder(name).values()].filter((doc) =>
                  query.parameters.every(
                    ({ name: parameter, value }) =>
                      doc[parameter.slice(1)] === value,
                  ),
                ),
              }),
            }),
            upsert: async (body: Doc) => {
              holder(name).set(body.id, stamp(body));
            },
            create: async (body: Doc) => {
              if (holder(name).has(body.id)) throw conflict();
              holder(name).set(body.id, stamp(body));
            },
            batch: async (
              operations: { id: string; resourceBody: object }[],
            ) => {
              for (const { id, resourceBody } of operations) {
                holder(name).set(id, stamp(resourceBody));
              }
              return {
                code: 200,
                result: operations.map(() => ({ statusCode: 200 })),
              };
            },
          },
        }),
      };
    }
  }
  return { ...original, CosmosClient: FakeCosmosClient };
});

const { createMemoryImageStore } = await import("../src/index");
const { COSMOS_CONTAINERS } = await import("../src/repositories/cosmos/sdk");
const { runSeed } = await import("../src/seed/seed");
const { readPhotoAsset } = await import("../src/seed/photo-assets");

const env = {
  COSMOS_ENDPOINT: "http://localhost:8081",
  COSMOS_DATABASE: "wcs",
  COSMOS_KEY: "stand-in-value-not-a-key",
};
const now = "2026-12-10T09:00:00.000Z";

const seed = (print: (line: string) => void = () => {}) =>
  runSeed({
    env,
    now,
    print,
    images: createMemoryImageStore(),
    readAsset: readPhotoAsset,
  });

const typesIn = (container: string) =>
  new Set(
    [...(fake.containers.get(container)?.docs.values() ?? [])].map(
      (doc) => doc.type,
    ),
  );

describe("F-33 AC-010 the seed fills the seven containers", () => {
  it("F-33 AC-010 creates the seven containers and writes each type into its own", async () => {
    await seed();
    expect([...fake.created].sort()).toEqual(
      Object.values(COSMOS_CONTAINERS)
        .map(({ id }) => id)
        .sort(),
    );
    expect(fake.created).toHaveLength(7);
    expect(fake.containers.has("catalog")).toBe(false);
    for (const { id, types } of Object.values(COSMOS_CONTAINERS)) {
      for (const type of typesIn(id)) expect(types).toContain(type);
    }
    expect(typesIn("content")).toEqual(
      new Set(["pageText", "policyVersion", "emailTemplate"]),
    );
    expect(typesIn("portfolio")).toEqual(
      new Set(["portfolioPhoto", "portfolioFilters"]),
    );
    expect(typesIn("services")).toEqual(new Set(["service"]));
    expect(typesIn("settings")).toEqual(
      new Set(["studioSettings", "pricingSettings"]),
    );
    expect(typesIn("bookings").size).toBe(0);
    expect(typesIn("referrers").size).toBe(0);
    expect(typesIn("holidays").size).toBe(0);
  });

  it("F-33 AC-010 rerunning creates no container and no document and keeps an edit", async () => {
    await seed();
    const settings = fake.containers.get("settings")?.docs;
    const studio = [...(settings?.values() ?? [])].find(
      (doc) => doc.type === "studioSettings",
    );
    expect(studio).toBeDefined();
    settings?.set(studio?.id ?? "", {
      ...(studio as Doc),
      email: "edited@x.test",
    });
    const before = fake.created.length;
    const counts = [...fake.containers.values()].map(({ docs }) => docs.size);
    const lines: string[] = [];
    await seed((line) => lines.push(line));
    expect(fake.created.length).toBe(before);
    expect([...fake.containers.values()].map(({ docs }) => docs.size)).toEqual(
      counts,
    );
    expect(lines.filter((line) => /: [1-9]\d* created/.test(line))).toEqual([]);
    expect(settings?.get(studio?.id ?? "")?.email).toBe("edited@x.test");
  });
});
