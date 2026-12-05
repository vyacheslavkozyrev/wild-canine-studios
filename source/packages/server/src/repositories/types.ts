import type {
  PageTextDocument,
  PageTextId,
  PortfolioPhotoDocument,
  PricingSettingsDocument,
  ServiceDocument,
  StudioSettingsDocument,
} from "@wcs/core";

// The repository interfaces of the content documents (architecture decision
// 30): one per document type, each with an in-memory and a Cosmos DB
// implementation. A repository applies no rule; it stores and reads.

/** The document types the repositories store, as in each document's `type`. */
export type DocumentType =
  | "studioSettings"
  | "pageText"
  | "service"
  | "pricingSettings"
  | "portfolioPhoto";

/**
 * Why a read or a write failed. It names the document type and a code, never
 * the content of a document.
 */
export type RepositoryError =
  | { readonly code: "unavailable"; readonly documentType: DocumentType }
  | { readonly code: "invalid_document"; readonly documentType: DocumentType };

export type RepositoryResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: RepositoryError };

/** A missing document is `null`, not an error. */
export type Found<T> = RepositoryResult<T | null>;

/** A repository of the one document of its type. */
export interface SingletonRepository<Doc> {
  get(): Promise<Found<Doc>>;
  /** Creates or replaces the document. */
  put(document: Doc): Promise<RepositoryResult<Doc>>;
}

/** A repository of many documents of one type, listed in a defined order. */
export interface CollectionRepository<Doc, Id extends string = string> {
  get(id: Id): Promise<Found<Doc>>;
  list(): Promise<RepositoryResult<readonly Doc[]>>;
  /** Creates or replaces the document with the same id. */
  put(document: Doc): Promise<RepositoryResult<Doc>>;
}

export type StudioSettingsRepository =
  SingletonRepository<StudioSettingsDocument>;

/** Lists in the order of `PAGE_TEXT_IDS`. */
export type PageTextRepository = CollectionRepository<
  PageTextDocument,
  PageTextId
>;

/** Lists by sort order, then by id. */
export type ServiceRepository = CollectionRepository<ServiceDocument>;

export type PricingSettingsRepository =
  SingletonRepository<PricingSettingsDocument>;

/** Lists by order, then by id. */
export type PortfolioPhotoRepository =
  CollectionRepository<PortfolioPhotoDocument>;
