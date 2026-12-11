import { describe, expect, it, vi } from "vitest";

const created = vi.hoisted(() => ({
  databases: [] as string[],
  containers: [] as { id: string; paths: string[] }[],
}));

vi.mock("@azure/cosmos", async (importOriginal) => {
  const original = await importOriginal<typeof import("@azure/cosmos")>();
  class FakeCosmosClient {
    databases = {
      createIfNotExists: async ({ id }: { id: string }) => {
        created.databases.push(id);
        return {
          database: {
            containers: {
              createIfNotExists: async (body: {
                id: string;
                partitionKey: { paths: string[] };
              }) => {
                created.containers.push({
                  id: body.id,
                  paths: body.partitionKey.paths,
                });
              },
            },
          },
        };
      },
    };
    database() {
      return { container: () => ({ items: {} }) };
    }
  }
  return { ...original, CosmosClient: FakeCosmosClient };
});

const { repositoriesFromEnv } = await import("../src/index");

describe("F-33 AC-001 ensureContainers", () => {
  it("F-33 AC-001 creates the database and the seven containers with their partition keys", async () => {
    const built = repositoriesFromEnv({
      COSMOS_ENDPOINT: "http://localhost:8081",
      COSMOS_DATABASE: "wcs",
      COSMOS_KEY: "stand-in-value-not-a-key",
    });
    await built.ensureContainers();
    expect(created.databases).toEqual(["wcs"]);
    expect(created.containers).toEqual([
      { id: "content", paths: ["/type"] },
      { id: "portfolio", paths: ["/id"] },
      { id: "services", paths: ["/type"] },
      { id: "bookings", paths: ["/type"] },
      { id: "referrers", paths: ["/type"] },
      { id: "settings", paths: ["/type"] },
      { id: "holidays", paths: ["/type"] },
    ]);
  });
});
