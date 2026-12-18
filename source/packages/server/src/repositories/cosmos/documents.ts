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
  validatePaymentDocument,
  validatePayoutDocument,
  validatePortfolioFilterListDocument,
  validatePortfolioPhotoDocument,
  validatePricingSettingsDocument,
  validateReferralShareDocument,
  validateReferrerDocument,
  validateReleaseDocument,
  validateSignatureRequestDocument,
  validateServiceDocument,
  validateStudioSettingsDocument,
  type BookingDocument,
  type ReleaseDocument,
  type Result,
  type SignatureRequestDocument,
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
  PaymentRepository,
  PayoutRepository,
  PortfolioFilterListRepository,
  PortfolioPhotoRepository,
  PricingSettingsRepository,
  ReferralShareRepository,
  ReferrerRepository,
  ReleaseRepository,
  RepositoryResult,
  ServiceRepository,
  SignatureRequestRepository,
  SingletonRepository,
  StudioSettingsRepository,
} from "../types.js";
import {
  batchSucceeded,
  containerOf,
  type CosmosDatabase,
  type CosmosQuery,
} from "./sdk.js";

// The Cosmos DB repositories of the five simple document types (F-07 AC-005,
// AC-007): the containers and partition keys of F-33 D1, point reads where the id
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

/** The stored documents of one type in its F-33 container: get, query, list, put. */
export function stored<Doc extends object>(
  database: CosmosDatabase,
  documentType: DocumentType,
  validate: (input: unknown) => Result<Doc>,
) {
  const { id: containerId, partitionKey } = containerOf(documentType);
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
    stored(db, "studioSettings", validateStudioSettingsDocument),
    STUDIO_SETTINGS_ID,
  );

export const createCosmosPricingSettingsRepository = (
  db: CosmosDatabase,
): PricingSettingsRepository =>
  singleton(
    stored(db, "pricingSettings", validatePricingSettingsDocument),
    PRICING_SETTINGS_ID,
  );

export const createCosmosPortfolioFilterListRepository = (
  db: CosmosDatabase,
): PortfolioFilterListRepository =>
  singleton(
    stored(db, "portfolioFilters", validatePortfolioFilterListDocument),
    PORTFOLIO_FILTERS_ID,
  );

export const createCosmosPageTextRepository = (
  db: CosmosDatabase,
): PageTextRepository =>
  collection(
    stored(db, "pageText", validatePageTextDocument),
    (a, b) => PAGE_TEXT_IDS.indexOf(a.id) - PAGE_TEXT_IDS.indexOf(b.id),
  );

/**
 * The services, partitioned by `/type` in `services`: `replaceAll` is one
 * transactional batch in the `service` partition, so every service is written
 * or none is (a batch holds at most 100 operations, far above the catalog).
 */
export function createCosmosServiceRepository(
  db: CosmosDatabase,
): ServiceRepository {
  const container = db.container(containerOf("service").id);
  return {
    ...collection(
      stored(db, "service", validateServiceDocument),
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
  const documents = stored(db, "holidayDate", validateHolidayDateDocument);
  const container = db.container(containerOf("holidayDate").id);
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
  const documents = stored(db, "booking", validateBookingDocument);
  const newest = (a: BookingDocument, b: BookingDocument) =>
    newestFirst(a.createdAt, b.createdAt) || byId(a, b);
  const sorted = async (query: CosmosQuery) => {
    const listed = await documents.query(query);
    return listed.ok
      ? { ok: true as const, value: listed.value.sort(newest) }
      : listed;
  };
  const container = db.container(containerOf("booking").id);
  const fail = (code: "unavailable" | "conflict") =>
    ({ ok: false, error: { code, documentType: "booking" } }) as const;
  return {
    get: documents.get,
    put: documents.put,
    delete: documents.delete,
    // One conditional replace on the etag read with the status just checked:
    // a write between the read and the replace is refused too (F-16 AC-010).
    async putIfStatus(document: BookingDocument, expectedStatus) {
      const item = container.item(document.id, "booking");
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
      if (current?.status !== expectedStatus || typeof etag !== "string") {
        return fail(checked.ok ? "conflict" : "unavailable");
      }
      try {
        await item.replace(document, etag);
        return { ok: true, value: document };
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        return fail(code === 412 || code === 404 ? "conflict" : "unavailable");
      }
    },
    async getByPayTokenHash(payTokenHash) {
      const listed = await sorted({
        query:
          "SELECT * FROM c WHERE c.type = @type AND c.payTokenHash = @payTokenHash",
        parameters: [
          { name: "@type", value: "booking" },
          { name: "@payTokenHash", value: payTokenHash },
        ],
      });
      return listed.ok ? { ok: true, value: listed.value[0] ?? null } : listed;
    },
    list: () =>
      sorted({
        query: "SELECT * FROM c WHERE c.type = @type",
        parameters: [{ name: "@type", value: "booking" }],
      }),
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

const oldestFirst = (a: string, b: string) => newestFirst(b, a);

export const createCosmosReleaseRepository = (
  db: CosmosDatabase,
): ReleaseRepository => {
  const documents = stored(db, "release", validateReleaseDocument);
  return {
    get: documents.get,
    put: documents.put,
    delete: documents.delete,
    async list() {
      const listed = await documents.query({
        query: "SELECT * FROM c WHERE c.type = @type",
        parameters: [{ name: "@type", value: "release" }],
      });
      return listed.ok
        ? {
            ok: true,
            value: listed.value.sort(
              (a, b) => oldestFirst(a.signedAt, b.signedAt) || byId(a, b),
            ),
          }
        : listed;
    },
    async listByBooking(bookingId) {
      const listed = await documents.query({
        query:
          "SELECT * FROM c WHERE c.type = @type AND c.bookingId = @bookingId",
        parameters: [
          { name: "@type", value: "release" },
          { name: "@bookingId", value: bookingId },
        ],
      });
      return listed.ok
        ? {
            ok: true,
            value: listed.value.sort(
              (a, b) => oldestFirst(a.signedAt, b.signedAt) || byId(a, b),
            ),
          }
        : listed;
    },
    async markCopySent(id, sentAt) {
      const found = await documents.get(id);
      if (!found.ok || found.value === null) return found;
      if (found.value.copySentAt !== undefined) return found;
      const marked: ReleaseDocument = {
        ...found.value,
        copySentAt: sentAt,
        updatedAt: sentAt,
      };
      return documents.put(marked);
    },
  };
};

export const createCosmosSignatureRequestRepository = (
  db: CosmosDatabase,
): SignatureRequestRepository => {
  const documents = stored(
    db,
    "signatureRequest",
    validateSignatureRequestDocument,
  );
  const container = db.container(containerOf("signatureRequest").id);
  const fail = (code: "unavailable" | "conflict") =>
    ({ ok: false, error: { code, documentType: "signatureRequest" } }) as const;
  const where = async (field: "bookingId" | "tokenHash", value: string) =>
    documents.query({
      query: `SELECT * FROM c WHERE c.type = @type AND c.${field} = @${field}`,
      parameters: [
        { name: "@type", value: "signatureRequest" },
        { name: `@${field}`, value },
      ],
    });
  return {
    get: documents.get,
    put: documents.put,
    delete: documents.delete,
    async getByTokenHash(tokenHash) {
      const listed = await where("tokenHash", tokenHash);
      return listed.ok ? { ok: true, value: listed.value[0] ?? null } : listed;
    },
    async listByBooking(bookingId) {
      const listed = await where("bookingId", bookingId);
      return listed.ok
        ? {
            ok: true,
            value: listed.value.sort(
              (a, b) => oldestFirst(a.createdAt, b.createdAt) || byId(a, b),
            ),
          }
        : listed;
    },
    // One conditional replace on the etag read with the status just checked:
    // a second signing between the read and the replace is refused too.
    async putIfPending(document: SignatureRequestDocument) {
      const item = container.item(document.id, "signatureRequest");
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
      if (current?.status !== "pending" || typeof etag !== "string") {
        return fail(checked.ok ? "conflict" : "unavailable");
      }
      try {
        await item.replace(document, etag);
        return { ok: true, value: document };
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        return fail(code === 412 || code === 404 ? "conflict" : "unavailable");
      }
    },
  };
};

export const createCosmosPaymentRepository = (
  db: CosmosDatabase,
): PaymentRepository => {
  const documents = stored(db, "payment", validatePaymentDocument);
  const container = db.container(containerOf("payment").id);
  const fail = (code: "unavailable" | "conflict") =>
    ({ ok: false, error: { code, documentType: "payment" } }) as const;
  const where = (field: string, value: string) =>
    documents.query({
      query: `SELECT * FROM c WHERE c.type = @type AND c.${field} = @${field}`,
      parameters: [
        { name: "@type", value: "payment" },
        { name: `@${field}`, value },
      ],
    });
  return {
    get: documents.get,
    put: documents.put,
    async getBySession(sessionId) {
      const listed = await where("stripeCheckoutSessionId", sessionId);
      return listed.ok ? { ok: true, value: listed.value[0] ?? null } : listed;
    },
    async list() {
      const listed = await documents.query({
        query: "SELECT * FROM c WHERE c.type = @type",
        parameters: [{ name: "@type", value: "payment" }],
      });
      return listed.ok
        ? {
            ok: true,
            value: listed.value.sort(
              (a, b) => oldestFirst(a.createdAt, b.createdAt) || byId(a, b),
            ),
          }
        : listed;
    },
    async listByBooking(bookingId) {
      const listed = await where("bookingId", bookingId);
      return listed.ok
        ? {
            ok: true,
            value: listed.value.sort(
              (a, b) => oldestFirst(a.createdAt, b.createdAt) || byId(a, b),
            ),
          }
        : listed;
    },
    async listRestoringByBooking(bookingId) {
      const listed = await documents.query({
        query:
          "SELECT * FROM c WHERE c.type = @type AND c.bookingId = @bookingId AND c.kind = @kind",
        parameters: [
          { name: "@type", value: "payment" },
          { name: "@bookingId", value: bookingId },
          { name: "@kind", value: "restoring" },
        ],
      });
      return listed.ok
        ? {
            ok: true,
            value: listed.value.sort(
              (a, b) => oldestFirst(a.createdAt, b.createdAt) || byId(a, b),
            ),
          }
        : listed;
    },
    async listByPaymentIntent(paymentIntentId) {
      const listed = await where("stripePaymentIntentId", paymentIntentId);
      return listed.ok
        ? {
            ok: true,
            value: listed.value.sort(
              (a, b) => oldestFirst(a.createdAt, b.createdAt) || byId(a, b),
            ),
          }
        : listed;
    },
    // A new payment is created (a second create of the id is a conflict); a
    // stored one is replaced on the etag just read (a write in between is a
    // conflict). The event is looked up in every payment first.
    async putIfAbsent(document, eventId) {
      const seen = await documents.query({
        query:
          "SELECT * FROM c WHERE c.type = @type AND ARRAY_CONTAINS(c.stripeEventIds, @stripeEventIds)",
        parameters: [
          { name: "@type", value: "payment" },
          { name: "@stripeEventIds", value: eventId },
        ],
      });
      if (!seen.ok) return seen;
      const [already] = seen.value;
      if (already) {
        return { ok: true, value: { applied: false, payment: already } };
      }
      const item = container.item(document.id, "payment");
      let resource: unknown;
      try {
        ({ resource } = await item.read());
      } catch (error) {
        if (!isNotFound(error)) return fail("unavailable");
      }
      try {
        if (resource === undefined) {
          await container.items.create(document);
        } else {
          const etag = (resource as { _etag?: unknown })._etag;
          if (typeof etag !== "string") return fail("unavailable");
          await item.replace(document, etag);
        }
        return { ok: true, value: { applied: true, payment: document } };
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        return fail(code === 409 || code === 412 ? "conflict" : "unavailable");
      }
    },
  };
};

const emailOrder = (document: { readonly key: string }) =>
  EMAIL_MESSAGES.findIndex(({ key }) => key === document.key);

/** The email templates, one per message key, in the `content` container. */
export const createCosmosEmailTemplateRepository = (
  db: CosmosDatabase,
): EmailTemplateRepository =>
  collection(
    stored(db, "emailTemplate", validateEmailTemplateDocument),
    (a, b) => emailOrder(a) - emailOrder(b) || byId(a, b),
  );

export const createCosmosReferrerRepository = (
  db: CosmosDatabase,
): ReferrerRepository =>
  collection(
    stored(db, "referrer", validateReferrerDocument),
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
    async list() {
      const listed = await documents.query({
        query: "SELECT * FROM c WHERE c.type = @type",
        parameters: [{ name: "@type", value: documents.documentType }],
      });
      return listed.ok
        ? { ok: true, value: listed.value.sort(newest) }
        : listed;
    },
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
    stored(db, "referralShare", validateReferralShareDocument),
    (a, b) => newestFirst(a.earnedAt, b.earnedAt) || byId(a, b),
  );

export const createCosmosPayoutRepository = (
  db: CosmosDatabase,
): PayoutRepository =>
  appendOnly(
    stored(db, "payout", validatePayoutDocument),
    (a, b) =>
      newestFirst(a.paidAt, b.paidAt) ||
      newestFirst(a.updatedAt, b.updatedAt) ||
      byId(a, b),
  );
