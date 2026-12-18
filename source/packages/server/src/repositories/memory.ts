import {
  EMAIL_MESSAGES,
  PAGE_TEXT_IDS,
  type BookingDocument,
  type EmailTemplateDocument,
  type HolidayDateDocument,
  type PageTextDocument,
  type PaymentDocument,
  type PayoutDocument,
  type GalleryDocument,
  type ReviewDocument,
  type OrderDocument,
  type PhotoDocument,
  type PortfolioPhotoDocument,
  type ReferralShareDocument,
  type ReferrerDocument,
  type ReleaseDocument,
  type ServiceDocument,
  type SignatureRequestDocument,
} from "@wcs/core";
import type {
  AppendOnlyRepository,
  BookingRepository,
  CollectionRepository,
  EmailTemplateRepository,
  Found,
  HolidayDateRepository,
  PageTextRepository,
  PaymentRepository,
  PayoutRepository,
  GalleryRepository,
  ReviewRepository,
  OrderRepository,
  PhotoRepository,
  PortfolioPhotoRepository,
  PortfolioFilterListRepository,
  PricingSettingsRepository,
  ReferralShareRepository,
  ReferrerRepository,
  ReleaseRepository,
  Repositories,
  ServiceRepository,
  SignatureRequestRepository,
  SingletonRepository,
  StudioSettingsRepository,
} from "./types.js";
import { createMemoryPolicyVersionRepository } from "./memory-policies.js";
import { createReferredBookingReader } from "./referred-bookings.js";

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

const emailOrder = (document: EmailTemplateDocument) =>
  EMAIL_MESSAGES.findIndex(({ key }) => key === document.key);

export const createMemoryStudioSettingsRepository =
  (): StudioSettingsRepository => memorySingleton();

export const createMemoryPricingSettingsRepository =
  (): PricingSettingsRepository => memorySingleton();

export const createMemoryPortfolioFilterListRepository =
  (): PortfolioFilterListRepository => memorySingleton();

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

export function createMemoryHolidayDateRepository(): HolidayDateRepository {
  const collection = memoryCollection<HolidayDateDocument, string>(
    (a, b) => byId({ id: a.date }, { id: b.date }) || byId(a, b),
  );
  // The check and the write run one at a time, as one conditional replace does.
  let queue: Promise<unknown> = Promise.resolve();
  return {
    ...collection,
    putIfVersion: (document, expectedVersion) => {
      const run = async () => {
        const found = await collection.get(document.id);
        if (!found.ok) return found;
        if (found.value?.version !== expectedVersion) {
          return {
            ok: false as const,
            error: {
              code: "conflict" as const,
              documentType: "holidayDate" as const,
            },
          };
        }
        return collection.put({ ...document, version: expectedVersion + 1 });
      };
      const result = queue.then(run);
      queue = result.catch(() => undefined);
      return result;
    },
  };
}

export function createMemoryBookingRepository(): BookingRepository {
  const collection = memoryCollection<BookingDocument, string>(
    (a, b) => newestFirst(a.createdAt, b.createdAt) || byId(a, b),
  );
  const matching = async (keep: (booking: BookingDocument) => boolean) => {
    const listed = await collection.list();
    return listed.ok
      ? { ok: true as const, value: listed.value.filter(keep) }
      : listed;
  };
  // The check and the write run one at a time, as one conditional replace does.
  let queue: Promise<unknown> = Promise.resolve();
  return {
    get: collection.get,
    put: collection.put,
    putIfStatus: (document, expectedStatus) => {
      const run = async () => {
        const found = await collection.get(document.id);
        if (!found.ok) return found;
        if (found.value?.status !== expectedStatus) {
          return {
            ok: false as const,
            error: {
              code: "conflict" as const,
              documentType: "booking" as const,
            },
          };
        }
        return collection.put(document);
      };
      const result = queue.then(run);
      queue = result.catch(() => undefined);
      return result;
    },
    delete: collection.delete,
    getByPayTokenHash: async (payTokenHash) => {
      const found = await matching((b) => b.payTokenHash === payTokenHash);
      return found.ok ? { ok: true, value: found.value[0] ?? null } : found;
    },
    list: () => matching(() => true),
    listRecentByFingerprint: (fingerprint, since) =>
      matching((b) => b.fingerprint === fingerprint && b.createdAt >= since),
    listByReferrer: (referrerId) =>
      matching((b) => b.referral?.referrerId === referrerId),
  };
}

const oldestFirst = (a: string, b: string) => newestFirst(b, a);

export function createMemoryReleaseRepository(): ReleaseRepository {
  const collection = memoryCollection<ReleaseDocument, string>(byId);
  return {
    get: collection.get,
    put: collection.put,
    delete: collection.delete,
    list: async () => {
      const listed = await collection.list();
      return listed.ok
        ? {
            ok: true as const,
            value: [...listed.value].sort(
              (a, b) => oldestFirst(a.signedAt, b.signedAt) || byId(a, b),
            ),
          }
        : listed;
    },
    listByBooking: async (bookingId) => {
      const listed = await collection.list();
      return listed.ok
        ? {
            ok: true as const,
            value: listed.value
              .filter((release) => release.bookingId === bookingId)
              .sort(
                (a, b) => oldestFirst(a.signedAt, b.signedAt) || byId(a, b),
              ),
          }
        : listed;
    },
    markCopySent: async (id, sentAt) => {
      const found = await collection.get(id);
      if (!found.ok || found.value === null) return found;
      if (found.value.copySentAt !== undefined) return found;
      const marked = { ...found.value, copySentAt: sentAt, updatedAt: sentAt };
      await collection.put(marked);
      return succeed(marked);
    },
  };
}

export function createMemorySignatureRequestRepository(): SignatureRequestRepository {
  const collection = memoryCollection<SignatureRequestDocument, string>(byId);
  const matching = async (
    keep: (request: SignatureRequestDocument) => boolean,
  ) => {
    const listed = await collection.list();
    return listed.ok
      ? { ok: true as const, value: listed.value.filter(keep) }
      : listed;
  };
  // The check and the write run one at a time, as one conditional replace does.
  let queue: Promise<unknown> = Promise.resolve();
  return {
    get: collection.get,
    put: collection.put,
    delete: collection.delete,
    getByTokenHash: async (tokenHash) => {
      const matches = await matching((r) => r.tokenHash === tokenHash);
      return matches.ok
        ? { ok: true as const, value: matches.value[0] ?? null }
        : matches;
    },
    listByBooking: async (bookingId) => {
      const matches = await matching((r) => r.bookingId === bookingId);
      return matches.ok
        ? {
            ok: true as const,
            value: matches.value.sort(
              (a, b) => oldestFirst(a.createdAt, b.createdAt) || byId(a, b),
            ),
          }
        : matches;
    },
    putIfPending: (document) => {
      const run = async () => {
        const found = await collection.get(document.id);
        if (!found.ok) return found;
        if (found.value?.status !== "pending") {
          return {
            ok: false as const,
            error: {
              code: "conflict" as const,
              documentType: "signatureRequest" as const,
            },
          };
        }
        return collection.put(document);
      };
      const result = queue.then(run);
      queue = result.catch(() => undefined);
      return result;
    },
  };
}

export function createMemoryPaymentRepository(): PaymentRepository {
  const collection = memoryCollection<PaymentDocument, string>(byId);
  const all = async () => {
    const listed = await collection.list();
    return listed.ok ? listed.value : [];
  };
  return {
    get: collection.get,
    put: collection.put,
    list: async () =>
      succeed(
        [...(await all())].sort(
          (a, b) => oldestFirst(a.createdAt, b.createdAt) || byId(a, b),
        ),
      ),
    getBySession: async (sessionId) =>
      succeed(
        (await all()).find((p) => p.stripeCheckoutSessionId === sessionId) ??
          null,
      ),
    listByBooking: async (bookingId) =>
      succeed(
        (await all())
          .filter((payment) => payment.bookingId === bookingId)
          .sort((a, b) => oldestFirst(a.createdAt, b.createdAt) || byId(a, b)),
      ),
    listRestoringByBooking: async (bookingId) =>
      succeed(
        (await all())
          .filter(
            (payment) =>
              payment.bookingId === bookingId && payment.kind === "restoring",
          )
          .sort((a, b) => oldestFirst(a.createdAt, b.createdAt) || byId(a, b)),
      ),
    listByPaymentIntent: async (paymentIntentId) =>
      succeed(
        (await all())
          .filter(
            (payment) => payment.stripePaymentIntentId === paymentIntentId,
          )
          .sort((a, b) => oldestFirst(a.createdAt, b.createdAt) || byId(a, b)),
      ),
    putIfAbsent: async (document, eventId) => {
      // No await between the check and the write: they run as one step.
      const seen = (await all()).find((p) =>
        p.stripeEventIds.includes(eventId),
      );
      if (seen) return succeed({ applied: false, payment: seen });
      await collection.put(document);
      return succeed({ applied: true, payment: structuredClone(document) });
    },
  };
}

export function createMemoryPhotoRepository(): PhotoRepository {
  const collection = memoryCollection<PhotoDocument, string>(
    (a, b) => oldestFirst(a.uploadedAt, b.uploadedAt) || byId(a, b),
  );
  // The check and the write run one at a time, as one conditional write does.
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(run: () => Promise<T>): Promise<T> => {
    const result = queue.then(run);
    queue = result.catch(() => undefined);
    return result;
  };
  return {
    get: collection.get,
    delete: collection.delete,
    put: (document, expectedVersion) =>
      serial(async () => {
        const found = await collection.get(document.id);
        if (!found.ok) return found;
        if ((found.value?.version ?? null) !== expectedVersion) {
          return {
            ok: false as const,
            error: {
              code: "conflict" as const,
              documentType: "photo" as const,
            },
          };
        }
        return collection.put(document);
      }),
    markDeleted: (id, at) =>
      serial(async () => {
        const found = await collection.get(id);
        if (!found.ok) return found;
        const photo = found.value;
        if (photo === null || photo.deletedAt !== undefined) return found;
        return collection.put({
          ...photo,
          deletedAt: at,
          updatedAt: at,
          version: photo.version + 1,
        });
      }),
    listByBooking: async (bookingId, { offset, limit }) => {
      const listed = await collection.list();
      if (!listed.ok) return listed;
      const own = listed.value.filter((photo) => photo.bookingId === bookingId);
      return succeed({
        photos: own.slice(offset, offset + limit),
        total: own.length,
      });
    },
  };
}

export function createMemoryGalleryRepository(): GalleryRepository {
  const collection = memoryCollection<GalleryDocument, string>(byId);
  // The check and the write run one at a time, as one conditional write does.
  let queue: Promise<unknown> = Promise.resolve();
  const where = async (
    match: (gallery: GalleryDocument) => boolean,
  ): Promise<Found<GalleryDocument>> => {
    const listed = await collection.list();
    return listed.ok ? succeed(listed.value.find(match) ?? null) : listed;
  };
  return {
    getByBooking: (bookingId) =>
      where((gallery) => gallery.bookingId === bookingId),
    getByLinkTokenHash: (hash) =>
      where((gallery) => gallery.linkTokenHash === hash),
    list: () => collection.list(),
    put: (document, expectedVersion) => {
      const run = async () => {
        const found = await collection.get(document.id);
        if (!found.ok) return found;
        if ((found.value?.version ?? null) !== expectedVersion) {
          return {
            ok: false as const,
            error: {
              code: "conflict" as const,
              documentType: "gallery" as const,
            },
          };
        }
        return collection.put(document);
      };
      const result = queue.then(run);
      queue = result.catch(() => undefined);
      return result;
    },
  };
}

export function createMemoryReviewRepository(): ReviewRepository {
  const collection = memoryCollection<ReviewDocument, string>(byId);
  // The check and the write run one at a time, as one conditional write does.
  let queue: Promise<unknown> = Promise.resolve();
  const where = async (
    match: (review: ReviewDocument) => boolean,
  ): Promise<Found<ReviewDocument>> => {
    const listed = await collection.list();
    return listed.ok ? succeed(listed.value.find(match) ?? null) : listed;
  };
  return {
    get: (id) => where((review) => review.id === id),
    getByBooking: (bookingId) =>
      where((review) => review.bookingId === bookingId),
    getByTokenHash: (hash) =>
      where((review) => review.invitationTokenHash === hash),
    list: () => collection.list(),
    put: (document, expectedVersion) => {
      const run = async () => {
        const found = await collection.get(document.id);
        if (!found.ok) return found;
        if ((found.value?.version ?? null) !== expectedVersion) {
          return {
            ok: false as const,
            error: {
              code: "conflict" as const,
              documentType: "review" as const,
            },
          };
        }
        return collection.put(document);
      };
      const result = queue.then(run);
      queue = result.catch(() => undefined);
      return result;
    },
  };
}

export function createMemoryOrderRepository(): OrderRepository {
  const collection = memoryCollection<OrderDocument, string>(byId);
  // The check and the write run one at a time, as one conditional write does.
  let queue: Promise<unknown> = Promise.resolve();
  const where = async (
    match: (order: OrderDocument) => boolean,
  ): Promise<Found<OrderDocument>> => {
    const listed = await collection.list();
    return listed.ok ? succeed(listed.value.find(match) ?? null) : listed;
  };
  return {
    getByBooking: (bookingId) =>
      where((order) => order.bookingId === bookingId),
    list: () => collection.list(),
    getBySession: (sessionId) =>
      where(
        (order) =>
          order.checkoutSessionId === sessionId ||
          order.voided?.sessionId === sessionId,
      ),
    put: (document, expectedVersion) => {
      const run = async () => {
        const found = await collection.get(document.id);
        if (!found.ok) return found;
        if ((found.value?.version ?? null) !== expectedVersion) {
          return {
            ok: false as const,
            error: {
              code: "conflict" as const,
              documentType: "order" as const,
            },
          };
        }
        return collection.put(document);
      };
      const result = queue.then(run);
      queue = result.catch(() => undefined);
      return result;
    },
  };
}

export const createMemoryEmailTemplateRepository =
  (): EmailTemplateRepository =>
    memoryCollection<EmailTemplateDocument, string>(
      (a, b) => emailOrder(a) - emailOrder(b) || byId(a, b),
    );

const byName = (a: ReferrerDocument, b: ReferrerDocument) =>
  byId({ id: a.name.toLowerCase() }, { id: b.name.toLowerCase() }) ||
  byId(a, b);

export const createMemoryReferrerRepository = (): ReferrerRepository =>
  memoryCollection<ReferrerDocument, string>(byName);

function memoryAppendOnly<
  Doc extends { readonly id: string; readonly referrerId: string },
>(
  documentType: "referralShare" | "payout",
  newestFirst: (a: Doc, b: Doc) => number,
): AppendOnlyRepository<Doc> {
  const stored = new Map<string, Doc>();
  return {
    list: () =>
      succeed(structuredClone([...stored.values()].sort(newestFirst))),
    listByReferrer: (referrerId) =>
      succeed(
        structuredClone(
          [...stored.values()]
            .filter((document) => document.referrerId === referrerId)
            .sort(newestFirst),
        ),
      ),
    append: (document) => {
      if (stored.has(document.id)) {
        return Promise.resolve({
          ok: false as const,
          error: { code: "unavailable" as const, documentType },
        });
      }
      stored.set(document.id, structuredClone(document));
      return succeed(structuredClone(document));
    },
  };
}

const newestFirst = (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0);

export const createMemoryReferralShareRepository =
  (): ReferralShareRepository =>
    memoryAppendOnly<ReferralShareDocument>(
      "referralShare",
      (a, b) => newestFirst(a.earnedAt, b.earnedAt) || byId(a, b),
    );

export const createMemoryPayoutRepository = (): PayoutRepository =>
  memoryAppendOnly<PayoutDocument>(
    "payout",
    (a, b) =>
      newestFirst(a.paidAt, b.paidAt) ||
      newestFirst(a.updatedAt, b.updatedAt) ||
      byId(a, b),
  );

/** A set of empty in-memory repositories, one per document type. */
export function createMemoryRepositories(): Repositories {
  const bookings = createMemoryBookingRepository();
  const orders = createMemoryOrderRepository();
  return {
    studioSettings: createMemoryStudioSettingsRepository(),
    pageTexts: createMemoryPageTextRepository(),
    services: createMemoryServiceRepository(),
    pricingSettings: createMemoryPricingSettingsRepository(),
    portfolioPhotos: createMemoryPortfolioPhotoRepository(),
    portfolioFilters: createMemoryPortfolioFilterListRepository(),
    policyVersions: createMemoryPolicyVersionRepository(),
    holidayDates: createMemoryHolidayDateRepository(),
    referrers: createMemoryReferrerRepository(),
    referralShares: createMemoryReferralShareRepository(),
    payouts: createMemoryPayoutRepository(),
    bookings,
    releases: createMemoryReleaseRepository(),
    signatureRequests: createMemorySignatureRequestRepository(),
    payments: createMemoryPaymentRepository(),
    photos: createMemoryPhotoRepository(),
    galleries: createMemoryGalleryRepository(),
    orders,
    reviews: createMemoryReviewRepository(),
    referredBookings: createReferredBookingReader(bookings, orders),
    emailTemplates: createMemoryEmailTemplateRepository(),
  };
}
