import {
  EMAIL_MESSAGES,
  PAGE_TEXT_IDS,
  PORTFOLIO_FILTERS_ID,
  PRICING_SETTINGS_ID,
  STUDIO_SETTINGS_ID,
  validateBookingDocument,
  validateEmailTemplateDocument,
  validateHolidayDateDocument,
  validatePageTextDocument,
  validatePayoutDocument,
  validatePortfolioFilterListDocument,
  validatePortfolioPhotoDocument,
  validatePricingSettingsDocument,
  validateReferralShareDocument,
  validateReferrerDocument,
  validateServiceDocument,
  validateStudioSettingsDocument,
  type BookingDocument,
  type Result,
} from "@wcs/core";
import type {
  AppendOnlyRepository,
  BookingRepository,
  CollectionRepository,
  DocumentType,
  EmailTemplateRepository,
  Found,
  HolidayDateRepository,
  PageTextRepository,
  PayoutRepository,
  PortfolioFilterListRepository,
  PortfolioPhotoRepository,
  PricingSettingsRepository,
  ReferralShareRepository,
  ReferrerRepository,
  RepositoryResult,
  ServiceRepository,
  SingletonRepository,
  StudioSettingsRepository,
} from "../types";
import {
  COSMOS_CONTAINERS,
  batchSucceeded,
  type CosmosDatabase,
  type CosmosQuery,
} from "./sdk";

// The Cosmos DB repositories of the five simple document types (F-07 AC-005,
// AC-007): the containers and partition keys of D7, point reads where the id
// is known, parameterised queries, and every document read checked by its
// `core` schema. A failure names the document type, never the content.

/** Cosmos DB adds system properties (`_rid`, `_etag`, `_ts`, …); `core` refuses them. */
const withoutSystemProperties = (resource: unknown): unknown =>
  typeof resource === "object" && resource !== null
    ? Object.fromEntries(
        Object.entries(resource).filter(([key]) => !key.startsWith("_")),
      )
    : resource;

const isNotFound = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 404;

/** The stored documents of one type in its D7 container: get, query, list, put. */
export function stored<Doc extends object>(
  database: CosmosDatabase,
  name: keyof typeof COSMOS_CONTAINERS,
  documentType: DocumentType,
  validate: (input: unknown) => Result<Doc>,
) {
  const { id: containerId, partitionKey } = COSMOS_CONTAINERS[name];
  const byType = partitionKey === "/type";
  const container = database.container(containerId);
  const fail = (code: "unavailable" | "invalid_document") =>
    ({ ok: false, error: { code, documentType } }) as const;
  const check = (resources: readonly unknown[]): RepositoryResult<Doc[]> => {
    const documents: Doc[] = [];
    for (const resource of resources) {
      const checked = validate(withoutSystemProperties(resource));
      if (!checked.ok) return fail("invalid_document");
      documents.push(checked.value);
    }
    return { ok: true, value: documents };
  };
  const query = async (
    parameterised: CosmosQuery,
  ): Promise<RepositoryResult<Doc[]>> => {
    // In a container partitioned by `/type`, the query is one partition.
    const options = byType ? { partitionKey: documentType } : {};
    try {
      const { resources } = await container.items
        .query(parameterised, options)
        .fetchAll();
      return check(resources);
    } catch {
      return fail("unavailable");
    }
  };
  return {
    async get(id: string): Promise<Found<Doc>> {
      let resource: unknown;
      try {
        const item = container.item(id, byType ? documentType : id);
        ({ resource } = await item.read());
      } catch (error) {
        return isNotFound(error)
          ? { ok: true, value: null }
          : fail("unavailable");
      }
      if (resource === undefined) return { ok: true, value: null };
      const checked = check([resource]);
      return checked.ok
        ? { ok: true, value: checked.value[0] ?? null }
        : checked;
    },
    documentType,
    check,
    query,
    list: () =>
      query({
        query: "SELECT * FROM c WHERE c.type = @type",
        parameters: [{ name: "@type", value: documentType }],
      }),
    async put(document: Doc): Promise<RepositoryResult<Doc>> {
      try {
        await container.items.upsert(document);
        return { ok: true, value: document };
      } catch {
        return fail("unavailable");
      }
    },
    /** Adds a document; one whose id is already stored is refused. */
    async create(document: Doc): Promise<RepositoryResult<Doc>> {
      try {
        await container.items.create(document);
        return { ok: true, value: document };
      } catch {
        return fail("unavailable");
      }
    },
    /** A point delete; a document already gone is not an error. */
    async delete(id: string): Promise<RepositoryResult<null>> {
      try {
        await container.item(id, byType ? documentType : id).delete();
        return { ok: true, value: null };
      } catch (error) {
        return isNotFound(error)
          ? { ok: true, value: null }
          : fail("unavailable");
      }
    },
  };
}

type Documents<Doc extends object> = ReturnType<typeof stored<Doc>>;

const singleton = <Doc extends object>(
  documents: Documents<Doc>,
  id: string,
): SingletonRepository<Doc> => ({
  get: () => documents.get(id),
  put: documents.put,
});

const collection = <Doc extends object>(
  documents: Documents<Doc>,
  compare: (a: Doc, b: Doc) => number,
): CollectionRepository<Doc> => ({
  get: documents.get,
  put: documents.put,
  list: async () => {
    const listed = await documents.list();
    return listed.ok ? { ok: true, value: listed.value.sort(compare) } : listed;
  },
});

const byId = (a: { id: string }, b: { id: string }) =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

export const createCosmosStudioSettingsRepository = (
  db: CosmosDatabase,
): StudioSettingsRepository =>
  singleton(
    stored(db, "content", "studioSettings", validateStudioSettingsDocument),
    STUDIO_SETTINGS_ID,
  );

export const createCosmosPricingSettingsRepository = (
  db: CosmosDatabase,
): PricingSettingsRepository =>
  singleton(
    stored(db, "catalog", "pricingSettings", validatePricingSettingsDocument),
    PRICING_SETTINGS_ID,
  );

export const createCosmosPortfolioFilterListRepository = (
  db: CosmosDatabase,
): PortfolioFilterListRepository =>
  singleton(
    stored(
      db,
      "portfolio",
      "portfolioFilters",
      validatePortfolioFilterListDocument,
    ),
    PORTFOLIO_FILTERS_ID,
  );

export const createCosmosPageTextRepository = (
  db: CosmosDatabase,
): PageTextRepository =>
  collection(
    stored(db, "content", "pageText", validatePageTextDocument),
    (a, b) => PAGE_TEXT_IDS.indexOf(a.id) - PAGE_TEXT_IDS.indexOf(b.id),
  );

/**
 * The services, partitioned by `/type` in `catalog`: `replaceAll` is one
 * transactional batch in the `service` partition, so every service is written
 * or none is (a batch holds at most 100 operations, far above the catalog).
 */
export function createCosmosServiceRepository(
  db: CosmosDatabase,
): ServiceRepository {
  const container = db.container(COSMOS_CONTAINERS.catalog.id);
  return {
    ...collection(
      stored(db, "catalog", "service", validateServiceDocument),
      (a, b) => a.sortOrder - b.sortOrder || byId(a, b),
    ),
    async replaceAll(documents) {
      if (documents.length === 0) return { ok: true, value: [] };
      try {
        const response = await container.items.batch(
          documents.map((document) => ({
            operationType: "Replace",
            id: document.id,
            resourceBody: document,
          })),
          "service",
        );
        if (batchSucceeded(response, documents.length)) {
          return { ok: true, value: documents };
        }
      } catch {
        // A thrown batch failed as a whole, as a returned failed one.
      }
      return {
        ok: false,
        error: { code: "unavailable", documentType: "service" },
      };
    },
  };
}

export const createCosmosPortfolioPhotoRepository = (
  db: CosmosDatabase,
): PortfolioPhotoRepository => {
  const documents = stored(
    db,
    "portfolio",
    "portfolioPhoto",
    validatePortfolioPhotoDocument,
  );
  return {
    ...collection(documents, (a, b) => a.order - b.order || byId(a, b)),
    delete: documents.delete,
  };
};

export const createCosmosHolidayDateRepository = (
  db: CosmosDatabase,
): HolidayDateRepository => {
  const documents = stored(
    db,
    "catalog",
    "holidayDate",
    validateHolidayDateDocument,
  );
  const container = db.container(COSMOS_CONTAINERS.catalog.id);
  const fail = (code: "unavailable" | "conflict") =>
    ({ ok: false, error: { code, documentType: "holidayDate" } }) as const;
  return {
    ...collection(
      documents,
      (a, b) => byId({ id: a.date }, { id: b.date }) || byId(a, b),
    ),
    delete: documents.delete,
    // One conditional replace on the etag read with the version just checked:
    // a write between the read and the replace is refused too (F-14 D5).
    async putIfVersion(document, expectedVersion) {
      const item = container.item(document.id, "holidayDate");
      let resource: unknown;
      try {
        ({ resource } = await item.read());
      } catch (error) {
        return isNotFound(error) ? fail("conflict") : fail("unavailable");
      }
      if (resource === undefined) return fail("conflict");
      const checked = documents.check([resource]);
      const current = checked.ok ? checked.value[0] : undefined;
      const etag = (resource as { _etag?: unknown } | undefined)?._etag;
      if (current?.version !== expectedVersion || typeof etag !== "string") {
        return fail(checked.ok ? "conflict" : "unavailable");
      }
      const written = { ...document, version: expectedVersion + 1 };
      try {
        await item.replace(written, etag);
        return { ok: true, value: written };
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        return fail(code === 412 || code === 404 ? "conflict" : "unavailable");
      }
    },
  };
};

export const createCosmosBookingRepository = (
  db: CosmosDatabase,
): BookingRepository => {
  const documents = stored(db, "catalog", "booking", validateBookingDocument);
  const newest = (a: BookingDocument, b: BookingDocument) =>
    newestFirst(a.createdAt, b.createdAt) || byId(a, b);
  const sorted = async (query: CosmosQuery) => {
    const listed = await documents.query(query);
    return listed.ok
      ? { ok: true as const, value: listed.value.sort(newest) }
      : listed;
  };
  return {
    get: documents.get,
    put: documents.put,
    listRecentByFingerprint: (fingerprint, since) =>
      sorted({
        query:
          "SELECT * FROM c WHERE c.type = @type AND c.fingerprint = @fingerprint AND c.createdAt >= @since",
        parameters: [
          { name: "@type", value: "booking" },
          { name: "@fingerprint", value: fingerprint },
          { name: "@since", value: since },
        ],
      }),
    listByReferrer: (referrerId) =>
      sorted({
        query:
          "SELECT * FROM c WHERE c.type = @type AND c.referral.referrerId = @referrerId",
        parameters: [
          { name: "@type", value: "booking" },
          { name: "@referrerId", value: referrerId },
        ],
      }),
  };
};

const emailOrder = (document: { readonly key: string }) =>
  EMAIL_MESSAGES.findIndex(({ key }) => key === document.key);

/** The email templates, one per message key, in the `content` container. */
export const createCosmosEmailTemplateRepository = (
  db: CosmosDatabase,
): EmailTemplateRepository =>
  collection(
    stored(db, "content", "emailTemplate", validateEmailTemplateDocument),
    (a, b) => emailOrder(a) - emailOrder(b) || byId(a, b),
  );

export const createCosmosReferrerRepository = (
  db: CosmosDatabase,
): ReferrerRepository =>
  collection(
    stored(db, "catalog", "referrer", validateReferrerDocument),
    (a, b) =>
      byId({ id: a.name.toLowerCase() }, { id: b.name.toLowerCase() }) ||
      byId(a, b),
  );

const newestFirst = (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0);

function appendOnly<
  Doc extends { readonly id: string; readonly referrerId: string },
>(
  documents: Documents<Doc>,
  newest: (a: Doc, b: Doc) => number,
): AppendOnlyRepository<Doc> {
  return {
    append: documents.create,
    async listByReferrer(referrerId) {
      // The type is the partition and the first parameter, as in `list`.
      const listed = await documents.query({
        query:
          "SELECT * FROM c WHERE c.type = @type AND c.referrerId = @referrerId",
        parameters: [
          { name: "@type", value: documents.documentType },
          { name: "@referrerId", value: referrerId },
        ],
      });
      return listed.ok
        ? { ok: true, value: listed.value.sort(newest) }
        : listed;
    },
  };
}

export const createCosmosReferralShareRepository = (
  db: CosmosDatabase,
): ReferralShareRepository =>
  appendOnly(
    stored(db, "catalog", "referralShare", validateReferralShareDocument),
    (a, b) => newestFirst(a.earnedAt, b.earnedAt) || byId(a, b),
  );

export const createCosmosPayoutRepository = (
  db: CosmosDatabase,
): PayoutRepository =>
  appendOnly(
    stored(db, "catalog", "payout", validatePayoutDocument),
    (a, b) =>
      newestFirst(a.paidAt, b.paidAt) ||
      newestFirst(a.updatedAt, b.updatedAt) ||
      byId(a, b),
  );
