import {
  PAGE_TEXT_IDS,
  type HolidayDateDocument,
  type PageTextDocument,
  type PortfolioPhotoDocument,
  type ServiceDocument,
} from "@wcs/core";
import type {
  CollectionRepository,
  HolidayDateRepository,
  PageTextRepository,
  PortfolioPhotoRepository,
  PricingSettingsRepository,
  Repositories,
  ServiceRepository,
  SingletonRepository,
  StudioSettingsRepository,
} from "./types";
import { createMemoryPolicyVersionRepository } from "./memory-policies";

// The in-memory repositories, for the tests and for local work without the
// emulator (architecture decision 30). Each keeps its own copies, so a caller
// changing an object it wrote or read never changes what is stored.

const succeed = <T>(value: T) => Promise.resolve({ ok: true as const, value });

function memorySingleton<Doc>(): SingletonRepository<Doc> {
  let stored: Doc | null = null;
  return {
    get: () => succeed(structuredClone(stored)),
    put: (document) => {
      stored = structuredClone(document);
      return succeed(structuredClone(document));
    },
  };
}

function memoryCollection<Doc extends { readonly id: Id }, Id extends string>(
  compare: (a: Doc, b: Doc) => number,
): CollectionRepository<Doc, Id> & {
  delete(id: Id): Promise<{ ok: true; value: null }>;
} {
  const stored = new Map<Id, Doc>();
  return {
    delete: (id) => {
      stored.delete(id);
      return succeed(null);
    },
    get: (id) => succeed(structuredClone(stored.get(id) ?? null)),
    list: () => succeed(structuredClone([...stored.values()].sort(compare))),
    put: (document) => {
      stored.set(document.id, structuredClone(document));
      return succeed(structuredClone(document));
    },
  };
}

const byId = (a: { id: string }, b: { id: string }) =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

export const createMemoryStudioSettingsRepository =
  (): StudioSettingsRepository => memorySingleton();

export const createMemoryPricingSettingsRepository =
  (): PricingSettingsRepository => memorySingleton();

export const createMemoryPageTextRepository = (): PageTextRepository =>
  memoryCollection<PageTextDocument, PageTextDocument["id"]>(
    (a, b) => PAGE_TEXT_IDS.indexOf(a.id) - PAGE_TEXT_IDS.indexOf(b.id),
  );

export function createMemoryServiceRepository(): ServiceRepository {
  const collection = memoryCollection<ServiceDocument, string>(
    (a, b) => a.sortOrder - b.sortOrder || byId(a, b),
  );
  return {
    ...collection,
    replaceAll: async (documents) => {
      for (const { id } of documents) {
        const found = await collection.get(id);
        // As a Cosmos DB batch whose Replace finds no document: nothing written.
        if (found.ok && found.value === null) {
          return {
            ok: false,
            error: { code: "unavailable", documentType: "service" },
          };
        }
      }
      for (const document of documents) await collection.put(document);
      return succeed(structuredClone([...documents]));
    },
  };
}

export const createMemoryPortfolioPhotoRepository =
  (): PortfolioPhotoRepository =>
    memoryCollection<PortfolioPhotoDocument, string>(
      (a, b) => a.order - b.order || byId(a, b),
    );

export const createMemoryHolidayDateRepository = (): HolidayDateRepository =>
  memoryCollection<HolidayDateDocument, string>(
    (a, b) => byId({ id: a.date }, { id: b.date }) || byId(a, b),
  );

/** A set of empty in-memory repositories, one per document type. */
export const createMemoryRepositories = (): Repositories => ({
  studioSettings: createMemoryStudioSettingsRepository(),
  pageTexts: createMemoryPageTextRepository(),
  services: createMemoryServiceRepository(),
  pricingSettings: createMemoryPricingSettingsRepository(),
  portfolioPhotos: createMemoryPortfolioPhotoRepository(),
  policyVersions: createMemoryPolicyVersionRepository(),
  holidayDates: createMemoryHolidayDateRepository(),
});
