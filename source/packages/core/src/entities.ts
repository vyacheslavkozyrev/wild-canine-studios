import type { CalendarDate } from "./calendar.js";
import type { PreferredChoice } from "./preferred-choices.js";

// The records of architecture.md §3. Money is integer cents; times are passed
// in; days and times of day are Chicago; ids, blobs and hashes are opaque.

export type Cents = number;
export type Instant = Date;
/** A Chicago wall-clock time, `HH:MM`. */
export type TimeOfDay = string;
export type Id = string;
export type BlobName = string;
export type SecretHash = string;

export type Language = "en" | "es";

export interface LocalizedText {
  readonly en: string;
  readonly es: string;
}

export type ServiceAvailability = "holiday" | "any_date";

export interface Service {
  readonly id: Id;
  readonly name: LocalizedText;
  readonly description: LocalizedText;
  readonly sessionMinutes: number;
  readonly photoCount: number;
  readonly priceCents: Cents;
  readonly availability: ServiceAvailability;
  readonly sortOrder: number;
  readonly active: boolean;
}

export interface PricingSettings {
  readonly depositCents: Cents;
  readonly extraPhotoCents: Cents;
  readonly referralDiscountPercent: number;
  readonly restoringFeeCents: Cents;
  readonly deliveryDays: number;
  readonly galleryWindowDays: number;
  readonly storageDays: number;
  readonly depositWaitHours: number;
  readonly reopenDays: number;
}

/**
 * The service and prices in force when a booking was requested (F-11 D1), so
 * a later catalog change never alters a booking or order already priced.
 */
export interface BookingTerms {
  readonly serviceId: Id;
  readonly name: LocalizedText;
  readonly sessionMinutes: number;
  readonly photoCount: number;
  readonly priceCents: Cents;
  readonly depositCents: Cents;
  readonly extraPhotoCents: Cents;
  readonly referralDiscountPercent: number;
  readonly deliveryDays: number;
}

export interface Referrer {
  readonly id: Id;
  readonly name: string;
  readonly contact: string;
  /** Unique, compared case-insensitively. */
  readonly code: string;
  /** Percent of the service price after the discount. */
  readonly sharePercent: number;
  readonly active: boolean;
}

export interface ReferralShare {
  readonly id: Id;
  readonly referrerId: Id;
  readonly bookingId: Id;
  readonly amountCents: Cents;
  readonly earnedAt: Instant;
}

export interface Payout {
  readonly id: Id;
  readonly referrerId: Id;
  readonly amountCents: Cents;
  readonly paidAt: Instant;
  readonly note?: string;
}

export type HolidaySlotStatus = "free" | "held" | "booked" | "closed";

export interface HolidaySlot {
  readonly startTime: TimeOfDay;
  readonly endTime: TimeOfDay;
  readonly status: HolidaySlotStatus;
}

export interface HolidayDate {
  readonly id: Id;
  readonly date: CalendarDate;
  readonly deliveryDate: CalendarDate;
  readonly published: boolean;
  readonly slots: readonly HolidaySlot[];
}

export type BookingStatus =
  | "requested"
  | "awaiting_deposit"
  | "declined"
  | "confirmed"
  | "cancelled_by_client"
  | "cancelled_by_studio"
  | "in_editing"
  | "gallery_open"
  | "delivered"
  | "closed"
  | "expired";

export interface Person {
  readonly name: string;
  readonly email: string;
}

export interface ClientContact extends Person {
  readonly phone: string;
}

export interface Pet {
  readonly name: string;
  readonly breed: string;
  readonly age: string;
}

export interface BookingReferral {
  readonly referrerId: Id;
  /** The discount rate at the time of the request. */
  readonly discountPercent: number;
}

export type RescheduleReason = "client" | "weather" | "studio";

export interface Reschedule {
  readonly at: Instant;
  readonly from: Instant;
  readonly to: Instant;
  readonly reason: RescheduleReason;
}

export interface Booking {
  readonly id: Id;
  readonly client: ClientContact;
  readonly pets: readonly Pet[];
  readonly childrenFirstNames: readonly string[];
  readonly otherAdults: readonly Person[];
  readonly concerns?: string;
  readonly location: string;
  readonly preferredTimes: readonly Instant[];
  /** F-14: one to three dates with a time-of-day band; `preferredTimes` stays empty. */
  readonly preferredChoices?: readonly PreferredChoice[];
  readonly holidaySlot?: {
    readonly holidayDateId: Id;
    readonly startTime: TimeOfDay;
  };
  readonly agreedTime?: Instant;
  readonly serviceId: Id;
  /** Built by `bookingTerms` at request time; never sent by the client. */
  readonly terms: BookingTerms;
  readonly referral?: BookingReferral;
  readonly notes?: string;
  readonly language: Language;
  readonly status: BookingStatus;
  /** The state a closed booking returns to when it is restored. */
  readonly statusBeforeClose?: "gallery_open" | "delivered";
  readonly depositPaymentId?: Id;
  readonly deliveryDueDate?: CalendarDate;
  readonly depositDeadline?: Instant;
  readonly reschedules: readonly Reschedule[];
}

export type SignerRole = "client" | "parent_or_guardian" | "other_adult";

export type ReleaseChoice =
  "private" | "pet_only" | "portfolio_only" | "full_promotion";

export type PartnerSharing =
  | { readonly share: true; readonly partnerName: string }
  | { readonly share: false };

/** A later change of choice; it applies to future use only. */
export interface ReleaseChange {
  readonly choice: ReleaseChoice;
  readonly partnerSharing: PartnerSharing;
  readonly changedAt: Instant;
}

/** Kept after the photos are deleted. */
export interface Release {
  readonly id: Id;
  readonly bookingId: Id;
  readonly signer: Person & { readonly role: SignerRole };
  readonly choice: ReleaseChoice;
  readonly partnerSharing: PartnerSharing;
  readonly rulesAccepted: boolean;
  readonly signedAt: Instant;
  readonly textVersion: string;
  readonly signedCopyBlob: BlobName;
  readonly changes: readonly ReleaseChange[];
}

export type SignatureRequest = {
  readonly id: Id;
  readonly bookingId: Id;
  readonly adult: Person;
  readonly tokenHash: SecretHash;
} & (
  | { readonly status: "pending" }
  | { readonly status: "signed"; readonly releaseId: Id }
);

export interface Photo {
  readonly id: Id;
  readonly originalBlob: BlobName;
  readonly previewBlob: BlobName;
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly uploadedAt: Instant;
  readonly selected: boolean;
  readonly delivered: boolean;
}

export interface SessionGallery {
  readonly id: Id;
  readonly bookingId: Id;
  readonly photos: readonly Photo[];
  readonly publishedAt?: Instant;
  readonly closesAt?: Instant;
  readonly reopenedUntil?: Instant;
  readonly deleteAfter?: Instant;
  readonly access: {
    readonly linkTokenHash: SecretHash;
    readonly passwordHash: SecretHash;
  };
}

export interface OrderTotals {
  readonly serviceCents: Cents;
  readonly referralDiscountCents: Cents;
  readonly depositCreditedCents: Cents;
  readonly extrasCents: Cents;
  readonly balanceCents: Cents;
}

export type OrderStatus = "awaiting_payment" | "paid";

export interface Order {
  readonly id: Id;
  readonly galleryId: Id;
  readonly serviceId: Id;
  readonly extraPhotoCount: number;
  readonly totals: OrderTotals;
  readonly balancePaymentId?: Id;
  readonly status: OrderStatus;
}

export type PaymentKind = "deposit" | "balance" | "refund" | "restoring";

export type PaymentStatus = "pending" | "succeeded" | "failed";

export interface Payment {
  readonly id: Id;
  readonly bookingId: Id;
  readonly kind: PaymentKind;
  readonly stripeCheckoutSessionId?: string;
  readonly stripePaymentIntentId?: string;
  readonly stripeRefundId?: string;
  readonly amountCents: Cents;
  readonly status: PaymentStatus;
  readonly at: Instant;
}

export type ReviewStatus = "invited" | "submitted" | "published" | "removed";

export type ReviewRemovalReason =
  "spam" | "abuse" | "threat" | "private_information" | "unrelated";

/** Never edited after submission. */
export interface ReviewSubmission {
  readonly shownName: string;
  readonly rating: number;
  readonly text: string;
  readonly disclosures: {
    readonly receivedDiscountOrGift: boolean;
    readonly connectedToBusiness: boolean;
  };
  /** The language of the form the review was written in. */
  readonly language: Language;
  readonly submittedAt: Instant;
}

export type Review = {
  readonly id: Id;
  readonly bookingId: Id;
  readonly invitationTokenHash: SecretHash;
} & (
  | { readonly status: "invited" }
  | {
      readonly status: "submitted" | "published";
      readonly submission: ReviewSubmission;
    }
  | {
      readonly status: "removed";
      readonly submission: ReviewSubmission;
      readonly removalReason: ReviewRemovalReason;
    }
);

export interface PortfolioImage {
  readonly id: Id;
  readonly webBlob: BlobName;
  readonly description: LocalizedText;
  readonly caption: LocalizedText;
  readonly filters: readonly string[];
  readonly sortOrder: number;
  readonly published: boolean;
  readonly best: boolean;
  readonly sourceBookingId?: Id;
}
