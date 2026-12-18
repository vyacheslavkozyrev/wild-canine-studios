import type {
  BookingDocument,
  BookingStatus,
  DocumentTime,
  DomainError,
  EmailTemplateDocument,
  GalleryDocument,
  ReviewDocument,
  HolidayDateDocument,
  OrderDocument,
  PageTextDocument,
  PageTextId,
  PhotoDocument,
  PolicyDraftInput,
  PolicyId,
  PolicyVersionDocument,
  PortfolioPhotoDocument,
  PortfolioFilterListDocument,
  PricingSettingsDocument,
  PayoutDocument,
  PaymentDocument,
  ReleaseDocument,
  SignatureRequestDocument,
  PublishedPolicyVersion,
  ReferralShareDocument,
  ReferrerDocument,
  ServiceDocument,
  StudioSettingsDocument,
} from "@wcs/core";

// The repository interfaces of the content documents (architecture decision
// 30): one per document type, each with an in-memory and a Cosmos DB
// implementation. A repository applies no rule; it stores and reads. The one
// exception is the policy version repository, which applies the `core` rules
// to the versions it holds, so a write and its check cannot drift apart.

/** The document types the repositories store, as in each document's `type`. */
export type DocumentType =
  | "studioSettings"
  | "pageText"
  | "service"
  | "pricingSettings"
  | "portfolioPhoto"
  | "portfolioFilters"
  | "policyVersion"
  | "holidayDate"
  | "booking"
  | "release"
  | "signatureRequest"
  | "payment"
  | "photo"
  | "gallery"
  | "review"
  | "order"
  | "referrer"
  | "referralShare"
  | "payout"
  | "referredBooking"
  | "emailTemplate";

/**
 * Why a read or a write failed. It names the document type and a code, never
 * the content of a document.
 */
export type RepositoryError =
  | { readonly code: "unavailable"; readonly documentType: DocumentType }
  | { readonly code: "invalid_document"; readonly documentType: DocumentType }
  /** A conditional write found the stored document changed (`putIfVersion`). */
  | { readonly code: "conflict"; readonly documentType: DocumentType };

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
export interface ServiceRepository extends CollectionRepository<ServiceDocument> {
  /**
   * Replaces stored services together (F-11 D6, the order of the services):
   * every one is written, or none is. A service not stored yet fails the
   * whole write, so it never creates one.
   */
  replaceAll(
    documents: readonly ServiceDocument[],
  ): Promise<RepositoryResult<readonly ServiceDocument[]>>;
}

export type PricingSettingsRepository =
  SingletonRepository<PricingSettingsDocument>;

/** The one list of portfolio filters (F-31). */
export type PortfolioFilterListRepository =
  SingletonRepository<PortfolioFilterListDocument>;

/** Lists by order, then by id. */
export interface PortfolioPhotoRepository extends CollectionRepository<PortfolioPhotoDocument> {
  /** Deletes the photo; one that is not stored is not an error (F-10 AC-029). */
  delete(id: string): Promise<RepositoryResult<null>>;
}

/** Lists in the order of the message catalog (F-09), keyed by the message key. */
export type EmailTemplateRepository =
  CollectionRepository<EmailTemplateDocument>;

/** Lists by date, then by id. */
export interface HolidayDateRepository extends CollectionRepository<HolidayDateDocument> {
  /** Deletes the date; one that is not stored is not an error. */
  delete(id: string): Promise<RepositoryResult<null>>;
  /**
   * Writes the date only when the stored `version` is `expectedVersion`
   * (F-14 D5), and stores it with the version raised by one. A date whose
   * stored version moved, or that is gone, is refused as `conflict` and
   * nothing is written.
   */
  putIfVersion(
    document: HolidayDateDocument,
    expectedVersion: number,
  ): Promise<RepositoryResult<HolidayDateDocument>>;
}

/** Lists by name (ignoring case), then by id. */
export type ReferrerRepository = CollectionRepository<ReferrerDocument>;

/**
 * The documents of a referrer that are only ever added (F-13 D4): there is no
 * update and no delete. An id already stored is refused as `unavailable` and
 * nothing is written.
 */
export interface AppendOnlyRepository<Doc> {
  /** Every document, in the same order (the dashboard, F-23: one read). */
  list(): Promise<RepositoryResult<readonly Doc[]>>;
  /** The referrer's documents, newest first, then by id. */
  listByReferrer(referrerId: string): Promise<RepositoryResult<readonly Doc[]>>;
  append(document: Doc): Promise<RepositoryResult<Doc>>;
}

/** Newest earned first. */
export type ReferralShareRepository =
  AppendOnlyRepository<ReferralShareDocument>;

/** Newest paid first (the day paid, then when it was recorded). */
export type PayoutRepository = AppendOnlyRepository<PayoutDocument>;

/** A booking that came from a referrer's code, as the Referrals section shows it. */
export interface ReferredBooking {
  readonly id: string;
  readonly status: BookingStatus;
  /** When the client sent the request (an instant). */
  readonly requestedAt: string;
  /** The English name of the service in the booking terms. */
  readonly serviceName: string;
  /** When the balance was paid (an instant); absent until the order is paid (F-19). */
  readonly paidAt?: string;
}

/** The booking requests (F-14), listed newest first, then by id. */
export interface BookingRepository {
  get(id: string): Promise<Found<BookingDocument>>;
  /** Creates or replaces the booking with the same id. */
  put(document: BookingDocument): Promise<RepositoryResult<BookingDocument>>;
  /**
   * Stores the booking only while the stored one still has status
   * `expectedStatus` (F-16 AC-010): a booking that moved meanwhile, or is gone,
   * is refused as `conflict` and nothing is written.
   */
  putIfStatus(
    document: BookingDocument,
    expectedStatus: BookingDocument["status"],
  ): Promise<RepositoryResult<BookingDocument>>;
  /** Deletes the booking; one that is not stored is not an error (F-15 AC-039). */
  delete(id: string): Promise<RepositoryResult<null>>;
  /** The booking whose `payTokenHash` is this hash, or none (F-16 AC-012). */
  getByPayTokenHash(payTokenHash: string): Promise<Found<BookingDocument>>;
  /** Every booking, newest first, then by id. */
  list(): Promise<RepositoryResult<readonly BookingDocument[]>>;
  /** The bookings with this fingerprint created at or after `since` (F-14 D4). */
  listRecentByFingerprint(
    fingerprint: string,
    since: DocumentTime,
  ): Promise<RepositoryResult<readonly BookingDocument[]>>;
  /** The bookings that carry a referral of this referrer. */
  listByReferrer(
    referrerId: string,
  ): Promise<RepositoryResult<readonly BookingDocument[]>>;
}

/** The signed releases (F-15), in the `bookings` container. */
export interface ReleaseRepository {
  get(id: string): Promise<Found<ReleaseDocument>>;
  /** Creates or replaces the release with the same id. */
  put(document: ReleaseDocument): Promise<RepositoryResult<ReleaseDocument>>;
  /** Deletes the release (a rolled-back request); one not stored is no error. */
  delete(id: string): Promise<RepositoryResult<null>>;
  /** Every release, oldest signed first, then by id (the dashboard, F-23: one read). */
  list(): Promise<RepositoryResult<readonly ReleaseDocument[]>>;
  /** The releases of a booking, oldest signed first, then by id. */
  listByBooking(
    bookingId: string,
  ): Promise<RepositoryResult<readonly ReleaseDocument[]>>;
  /**
   * Records that the signed copy was emailed at `sentAt` and returns the
   * release; one already marked keeps its first time, and a release that is
   * not stored is `null`.
   */
  markCopySent(
    id: string,
    sentAt: DocumentTime,
  ): Promise<Found<ReleaseDocument>>;
}

/** The signing links of the other adults (F-15), in the `bookings` container. */
export interface SignatureRequestRepository {
  get(id: string): Promise<Found<SignatureRequestDocument>>;
  /** The request with this token hash, or `null`. */
  getByTokenHash(tokenHash: string): Promise<Found<SignatureRequestDocument>>;
  /** Creates or replaces the request with the same id. */
  put(
    document: SignatureRequestDocument,
  ): Promise<RepositoryResult<SignatureRequestDocument>>;
  /**
   * Stores the signed request only while the stored one is still pending
   * (F-15 AC-022): a request already signed, gone, or changed by a signing
   * in between is refused as `conflict` and nothing is written.
   */
  putIfPending(
    document: SignatureRequestDocument,
  ): Promise<RepositoryResult<SignatureRequestDocument>>;
  /** The requests of a booking, oldest first, then by id. */
  listByBooking(
    bookingId: string,
  ): Promise<RepositoryResult<readonly SignatureRequestDocument[]>>;
  /** Deletes the request; one that is not stored is not an error. */
  delete(id: string): Promise<RepositoryResult<null>>;
}

/** The deposit and refund payments of F-16 (decision 43), in the `bookings` container. */
export interface PaymentRepository {
  get(id: string): Promise<Found<PaymentDocument>>;
  /** Creates or replaces the payment with the same id. */
  put(document: PaymentDocument): Promise<RepositoryResult<PaymentDocument>>;
  /** The payment of this Stripe Checkout Session, or `null`. */
  getBySession(sessionId: string): Promise<Found<PaymentDocument>>;
  /** Every payment, oldest first, then by id (the dashboard, F-23: one read). */
  list(): Promise<RepositoryResult<readonly PaymentDocument[]>>;
  /** The payments of a booking, oldest first, then by id. */
  listByBooking(
    bookingId: string,
  ): Promise<RepositoryResult<readonly PaymentDocument[]>>;
  /** The `restoring` payments of a booking (F-21), oldest first, then by id. */
  listRestoringByBooking(
    bookingId: string,
  ): Promise<RepositoryResult<readonly PaymentDocument[]>>;
  /** The payments of this Stripe payment intent (the deposit and its refund), oldest first, then by id. */
  listByPaymentIntent(
    paymentIntentId: string,
  ): Promise<RepositoryResult<readonly PaymentDocument[]>>;
  /**
   * Stores the payment, which lists `eventId` among its `stripeEventIds`, only
   * when no stored payment lists that Stripe event yet (F-16 AC-022): a repeated
   * event stores nothing and answers `applied: false` with the payment it
   * found. A payment changed by another write in between is refused as
   * `conflict`.
   */
  putIfAbsent(
    document: PaymentDocument,
    eventId: string,
  ): Promise<
    RepositoryResult<{
      readonly applied: boolean;
      readonly payment: PaymentDocument;
    }>
  >;
}

/** One page of a booking's photos and how many it has in all. */
export interface PhotoPage {
  readonly photos: readonly PhotoDocument[];
  readonly total: number;
}

/** The session photos of F-17 (decision 44), in the `bookings` container. */
export interface PhotoRepository {
  get(id: string): Promise<Found<PhotoDocument>>;
  /**
   * Writes the photo only while the stored `version` is `expectedVersion`
   * (`null`: no photo with this id is stored yet). A photo that moved, was
   * removed, or already exists is refused as `conflict` and nothing is
   * written. The document is stored as given: the caller raises its version.
   */
  put(
    document: PhotoDocument,
    expectedVersion: number | null,
  ): Promise<RepositoryResult<PhotoDocument>>;
  /** The photos of a booking, oldest upload first, then by id, `limit` from `offset`. */
  listByBooking(
    bookingId: string,
    page: { readonly offset: number; readonly limit: number },
  ): Promise<RepositoryResult<PhotoPage>>;
  /** Deletes the photo; one that is not stored is not an error. */
  delete(id: string): Promise<RepositoryResult<null>>;
  /**
   * Marks the photo deleted (F-21): sets `deletedAt` and raises the version,
   * keeping the record. A photo already marked is left as it is; one that is
   * not stored answers `null`; a photo that moved in between is `conflict`.
   */
  markDeleted(
    id: string,
    at: string,
  ): Promise<RepositoryResult<PhotoDocument | null>>;
}

/** The client galleries of F-18 (decision 45), in the `bookings` container. */
export interface GalleryRepository {
  /** The gallery of a booking, or `null`. */
  getByBooking(bookingId: string): Promise<Found<GalleryDocument>>;
  /** The gallery whose `linkTokenHash` is this hash, or `null`. */
  getByLinkTokenHash(linkTokenHash: string): Promise<Found<GalleryDocument>>;
  /** Every gallery, by booking id (F-21: the daily job). */
  list(): Promise<RepositoryResult<readonly GalleryDocument[]>>;
  /**
   * Writes the gallery only while the stored `version` is `expectedVersion`
   * (`null`: no gallery of this booking is stored yet). A gallery that moved
   * or already exists is refused as `conflict` and nothing is written. The
   * document is stored as given: the caller raises its version.
   */
  put(
    document: GalleryDocument,
    expectedVersion: number | null,
  ): Promise<RepositoryResult<GalleryDocument>>;
}

/** The reviews of F-22 (decision 49), in the `bookings` container. */
export interface ReviewRepository {
  /** The review with this id, or `null`. */
  get(id: string): Promise<Found<ReviewDocument>>;
  /** The review of a booking, or `null`. */
  getByBooking(bookingId: string): Promise<Found<ReviewDocument>>;
  /** The review whose `invitationTokenHash` is this hash, or `null`. */
  getByTokenHash(tokenHash: string): Promise<Found<ReviewDocument>>;
  /** Every review, by booking id. */
  list(): Promise<RepositoryResult<readonly ReviewDocument[]>>;
  /**
   * Writes the review only while the stored `version` is `expectedVersion`
   * (`null`: no review of this booking is stored yet). A review that moved or
   * already exists is refused as `conflict` and nothing is written, so two
   * submits with one token store one review. The document is stored as given:
   * the caller raises its version.
   */
  put(
    document: ReviewDocument,
    expectedVersion: number | null,
  ): Promise<RepositoryResult<ReviewDocument>>;
}

/** The orders of F-19 (decision 46), in the `bookings` container. */
export interface OrderRepository {
  /** The order of a booking, or `null`. */
  getByBooking(bookingId: string): Promise<Found<OrderDocument>>;
  /** Every order, by id (the dashboard, F-23: one read). */
  list(): Promise<RepositoryResult<readonly OrderDocument[]>>;
  /**
   * The order whose current or voided Checkout Session is this id, or `null`
   * (a session voided by a selection change can still complete).
   */
  getBySession(sessionId: string): Promise<Found<OrderDocument>>;
  /**
   * Writes the order only while the stored `version` is `expectedVersion`
   * (`null`: no order of this booking is stored yet). An order that moved or
   * already exists is refused as `conflict` and nothing is written. The
   * document is stored as given: the caller raises its version.
   */
  put(
    document: OrderDocument,
    expectedVersion: number | null,
  ): Promise<RepositoryResult<OrderDocument>>;
}

/**
 * The bookings that used a referrer's code, read from the bookings with a
 * referral (F-14); F-19 fills the shares (F-13 D1). F-13 only reads.
 */
export interface ReferredBookingReader {
  listByReferrer(
    referrerId: string,
  ): Promise<RepositoryResult<readonly ReferredBooking[]>>;
}

/**
 * The result of a policy version change: a repository error, or the `core`
 * rule that refused it (`draft_exists`, `version_not_greater`, `not_a_draft`,
 * `not_found`, …). A refused change writes nothing.
 */
export type PolicyChangeResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: RepositoryError | DomainError };

/** The versions of the policies, applying the rules of `core` to each change. */
export interface PolicyVersionRepository {
  /** The versions of one policy, by version (`compareVersions`). */
  list(
    policyId: PolicyId,
  ): Promise<RepositoryResult<readonly PolicyVersionDocument[]>>;
  get(
    policyId: PolicyId,
    version: string,
  ): Promise<Found<PolicyVersionDocument>>;
  /** Writes a new draft (`createDraft`). */
  createDraft(
    input: PolicyDraftInput,
    now: DocumentTime,
  ): Promise<PolicyChangeResult<PolicyVersionDocument>>;
  /** Replaces a draft's texts and legal review (`editDraft`). */
  replaceDraft(
    input: PolicyDraftInput,
    now: DocumentTime,
  ): Promise<PolicyChangeResult<PolicyVersionDocument>>;
  /**
   * Publishes a draft with the owner's choice of `legalReview` (`publishDraft`,
   * which refuses a value outside `pending` and `reviewed`): the published
   * draft and the retired previous version are written together, or neither
   * is.
   */
  publish(
    policyId: PolicyId,
    version: string,
    legalReview: unknown,
    now: DocumentTime,
  ): Promise<PolicyChangeResult<PublishedPolicyVersion>>;
  /**
   * Deletes a draft (`discardDraft`, F-08 AC-036) and returns it; a published
   * or retired version is refused with `not_a_draft`.
   */
  deleteDraft(
    policyId: PolicyId,
    version: string,
  ): Promise<PolicyChangeResult<PolicyVersionDocument>>;
}

/** One repository per document type, as the read and change functions use them. */
export interface Repositories {
  readonly studioSettings: StudioSettingsRepository;
  readonly pageTexts: PageTextRepository;
  readonly services: ServiceRepository;
  readonly pricingSettings: PricingSettingsRepository;
  readonly portfolioPhotos: PortfolioPhotoRepository;
  readonly portfolioFilters: PortfolioFilterListRepository;
  readonly policyVersions: PolicyVersionRepository;
  readonly holidayDates: HolidayDateRepository;
  readonly bookings: BookingRepository;
  readonly releases: ReleaseRepository;
  readonly signatureRequests: SignatureRequestRepository;
  readonly payments: PaymentRepository;
  readonly photos: PhotoRepository;
  readonly galleries: GalleryRepository;
  readonly orders: OrderRepository;
  readonly reviews: ReviewRepository;
  readonly referrers: ReferrerRepository;
  readonly referralShares: ReferralShareRepository;
  readonly payouts: PayoutRepository;
  readonly referredBookings: ReferredBookingReader;
  readonly emailTemplates: EmailTemplateRepository;
}
