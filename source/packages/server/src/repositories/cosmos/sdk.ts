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
  ): {
    read(): Promise<{ readonly resource?: unknown }>;
    /** A point delete; throws when it fails. */
    delete(): Promise<unknown>;
    /**
     * Replaces the document only if its `_etag` still is `etag`; throws code
     * 412 when it moved, and 404 when the document is gone.
     */
    replace(body: object, etag: string): Promise<unknown>;
  };
  readonly items: {
    query(
      query: CosmosQuery,
      options?: { readonly partitionKey?: string },
    ): { fetchAll(): Promise<{ readonly resources: readonly unknown[] }> };
    upsert(body: object): Promise<unknown>;
    /** Adds a new document; throws when its id is already stored. */
    create(body: object): Promise<unknown>;
    /** A transactional batch in one partition: every operation or none. */
    batch(
      operations: CosmosReplaceOperation[],
      partitionKeyValue: string,
    ): Promise<CosmosBatchResponse>;
  };
}

/** Replaces the document `id` with `resourceBody`; fails if it is missing. */
export interface CosmosReplaceOperation {
  readonly operationType: "Replace";
  readonly id: string;
  readonly resourceBody: object;
}

/** A failed batch may be returned, not thrown: its codes say so. */
export interface CosmosBatchResponse {
  readonly code?: number;
  readonly result?: readonly { readonly statusCode: number }[];
}

const isSuccess = (code: number) => code >= 200 && code < 300;

/** Written only when every operation reports success; a missing result is a failure. */
export const batchSucceeded = (
  { code, result }: CosmosBatchResponse,
  operations: number,
) =>
  (code === undefined || isSuccess(code)) &&
  result?.length === operations &&
  result.every(({ statusCode }) => isSuccess(statusCode));

export interface CosmosDatabase {
  container(id: string): CosmosContainer;
}

/** One container: its id, partition key path and the document types it holds. */
export interface CosmosContainerSpec {
  readonly id: string;
  readonly partitionKey: "/type" | "/id";
  readonly types: readonly string[];
}

/** The containers of F-33 D1, their partition keys and the types each holds. */
export const COSMOS_CONTAINERS = {
  content: {
    id: "content",
    partitionKey: "/type",
    types: ["pageText", "policyVersion", "emailTemplate"],
  },
  portfolio: {
    id: "portfolio",
    partitionKey: "/id",
    types: ["portfolioPhoto", "portfolioFilters"],
  },
  services: { id: "services", partitionKey: "/type", types: ["service"] },
  bookings: {
    id: "bookings",
    partitionKey: "/type",
    types: [
      "booking",
      "release",
      "signatureRequest",
      "payment",
      "photo",
      "gallery",
      "order",
      "review",
    ],
  },
  referrers: {
    id: "referrers",
    partitionKey: "/type",
    types: ["referrer", "referralShare", "payout"],
  },
  settings: {
    id: "settings",
    partitionKey: "/type",
    types: ["studioSettings", "pricingSettings"],
  },
  holidays: { id: "holidays", partitionKey: "/type", types: ["holidayDate"] },
} as const satisfies Record<string, CosmosContainerSpec>;

/** A document type that is in no container, or in two: nothing is written. */
export class CosmosContainerMapError extends Error {
  readonly documentType: string;
  readonly reason: "unmapped" | "ambiguous";

  constructor(documentType: string, reason: "unmapped" | "ambiguous") {
    super(`document type ${documentType} is ${reason} in the container map`);
    this.documentType = documentType;
    this.reason = reason;
    this.name = "CosmosContainerMapError";
  }
}

/** The container that holds `documentType`; refuses an unmapped or doubly mapped type. */
export function containerOf(
  documentType: string,
  containers: Readonly<Record<string, CosmosContainerSpec>> = COSMOS_CONTAINERS,
): CosmosContainerSpec {
  const holding = Object.values(containers).filter(({ types }) =>
    types.includes(documentType),
  );
  const [only, ...others] = holding;
  if (only === undefined) {
    throw new CosmosContainerMapError(documentType, "unmapped");
  }
  if (others.length > 0) {
    throw new CosmosContainerMapError(documentType, "ambiguous");
  }
  return only;
}

/**
 * The SDK's database, seen through the structural types above. A batch body
 * is copied into a plain object, the SDK's JSON object type.
 */
export const cosmosDatabase = (database: Database): CosmosDatabase => ({
  container: (id): CosmosContainer => {
    const container = database.container(id);
    const { items } = container;
    return {
      item: (itemId, partitionKeyValue) => {
        const item = container.item(itemId, partitionKeyValue);
        return {
          read: () => item.read(),
          delete: () => item.delete(),
          replace: (body, etag) =>
            item.replace(body, {
              accessCondition: { type: "IfMatch", condition: etag },
            }),
        };
      },
      items: {
        query: (query, options) => items.query(query, options),
        upsert: (body) => items.upsert(body),
        create: (body) => items.create(body),
        batch: (operations, partitionKeyValue) =>
          items.batch(
            operations.map(({ operationType, id, resourceBody }) => ({
              operationType,
              id,
              resourceBody: { ...resourceBody },
            })),
            partitionKeyValue,
          ),
      },
    };
  },
});
