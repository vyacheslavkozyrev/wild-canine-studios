import type { Database } from "@azure/cosmos";

// The part of the Cosmos DB SDK the repositories use, as structural types, so
// the tests can pass a fake without importing the SDK (F-07 AC-007, AC-008).

/** A parameterised query: values go in `parameters`, never in `query`. */
export interface CosmosQuery {
  readonly query: string;
  readonly parameters: {
    readonly name: string;
    readonly value: string;
  }[];
}

export interface CosmosContainer {
  item(
    id: string,
    partitionKeyValue: string,
  ): { read(): Promise<{ readonly resource?: unknown }> };
  readonly items: {
    query(
      query: CosmosQuery,
      options?: { readonly partitionKey?: string },
    ): { fetchAll(): Promise<{ readonly resources: readonly unknown[] }> };
    upsert(body: object): Promise<unknown>;
  };
}

export interface CosmosDatabase {
  container(id: string): CosmosContainer;
}

/** The containers of F-07 D7 and their partition keys. */
export const COSMOS_CONTAINERS = {
  content: { id: "content", partitionKey: "/type" },
  catalog: { id: "catalog", partitionKey: "/type" },
  portfolio: { id: "portfolio", partitionKey: "/id" },
} as const;

/** The SDK's database, seen through the structural types above. */
export const cosmosDatabase = (database: Database): CosmosDatabase => ({
  container: (id): CosmosContainer => database.container(id),
});
