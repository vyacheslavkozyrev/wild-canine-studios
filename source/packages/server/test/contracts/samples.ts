import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  PAGE_TEXT_IDS,
  PORTFOLIO_FILTERS_ID,
  PRICING_SETTINGS_ID,
  STUDIO_SETTINGS_ID,
  type BookingDocument,
  type EmailTemplateDocument,
  type GalleryDocument,
  type OrderDocument,
  type ReviewDocument,
  type HolidayDateDocument,
  type PageTextDocument,
  type PayoutDocument,
  type PhotoDocument,
  type PortfolioPhotoDocument,
  type PortfolioFilterListDocument,
  type PricingSettingsDocument,
  type ReferralShareDocument,
  type ReferrerDocument,
  type PaymentDocument,
  type ReleaseDocument,
  type ServiceDocument,
  type SignatureRequestDocument,
  type StudioSettingsDocument,
} from "@wcs/core";

// Sample documents for the contract suites, valid by their `core` schemas so
// the same samples serve the Cosmos DB run. No client data in them.

const updatedAt = "2026-12-05T10:00:00.000Z";

export const studioSettings: StudioSettingsDocument = {
  id: STUDIO_SETTINGS_ID,
  type: "studioSettings",
  name: "Sample Studio",
  email: "studio@example.com",
  ownerFirstName: "Sam",
  siteUrl: "https://example.com",
  phone: "",
  instagramHandle: "",
  serviceArea: {
    baseCity: "Sampletown",
    baseState: "IL",
    radiusMiles: 30,
    statement: { en: "Sessions on location.", es: "Sesiones en el lugar." },
  },
  updatedAt,
};

export const pricingSettings: PricingSettingsDocument = {
  ...DEFAULT_PRICING_SETTINGS,
  id: PRICING_SETTINGS_ID,
  type: "pricingSettings",
  updatedAt,
};

export const portfolioFilters: PortfolioFilterListDocument = {
  id: PORTFOLIO_FILTERS_ID,
  type: "portfolioFilters",
  filters: [
    { key: "dogs", name: { en: "Dogs", es: "Perros" } },
    { key: "cats", name: { en: "Cats", es: "Gatos" } },
  ],
  updatedAt,
};

/** One per page text id, in the order of `PAGE_TEXT_IDS`. */
export const pageTexts: readonly PageTextDocument[] = PAGE_TEXT_IDS.map(
  (id) => ({
    id,
    type: "pageText",
    body: { en: `# ${id}\n`, es: `# ${id} (es)\n` },
    updatedAt,
  }),
);

/** In their sort order; the ids sort the other way round. */
export const services: readonly ServiceDocument[] = LAUNCH_SERVICES.map(
  (service, index) => ({
    ...service,
    id: `service-${String(9 - index)}`,
    sortOrder: (index + 1) * 10,
    type: "service",
    updatedAt,
  }),
);

/** In their order; the ids sort the other way round. */
export const portfolioPhotos: readonly PortfolioPhotoDocument[] = [3, 2, 1].map(
  (n, index) => ({
    id: `photo-${String(n)}`,
    type: "portfolioPhoto",
    width: 1000,
    height: 1280,
    description: { en: `Photo ${String(n)}`, es: `Foto ${String(n)}` },
    caption: { en: `Caption ${String(n)}`, es: "" },
    filters: ["dogs"],
    imageVersion: "1",
    order: index - 1,
    published: true,
    bestPhoto: index === 0,
    updatedAt,
  }),
);

/** Services of the same sort order, in id order. */
export const tiedServices: readonly ServiceDocument[] = services
  .slice(0, 2)
  .map((service, index) => ({
    ...service,
    id: `service-tied-${String(index)}`,
    sortOrder: 10,
  }));

/** Photos of the same order, in id order. */
export const tiedPortfolioPhotos: readonly PortfolioPhotoDocument[] =
  portfolioPhotos.slice(0, 2).map((photo, index) => ({
    ...photo,
    id: `photo-tied-${String(index)}`,
    order: 0,
  }));

const holidayDate = (id: string, date: string): HolidayDateDocument => ({
  id,
  type: "holidayDate",
  date,
  deliveryDate: "2026-12-20",
  published: true,
  slots: [
    { startTime: "10:00", endTime: "10:30", status: "free" },
    { startTime: "10:30", endTime: "11:00", status: "closed" },
  ],
  version: 0,
  updatedAt,
});

/** In date order; the ids sort the other way round. */
export const holidayDates: readonly HolidayDateDocument[] = [
  holidayDate("holiday-3", "2026-12-12"),
  holidayDate("holiday-2", "2026-12-13"),
  holidayDate("holiday-1", "2026-12-19"),
];

/** Dates on the same day, in id order. */
export const tiedHolidayDates: readonly HolidayDateDocument[] = [
  holidayDate("holiday-tied-0", "2026-12-12"),
  holidayDate("holiday-tied-1", "2026-12-12"),
];

const emailTemplate = (
  key: string,
  spanish: boolean,
): EmailTemplateDocument => ({
  id: key,
  type: "emailTemplate",
  key,
  subject: spanish ? { en: "Subject", es: "Asunto" } : { en: "Subject" },
  body: spanish ? { en: "Body", es: "Cuerpo" } : { en: "Body" },
  updatedAt,
});

/** In catalog order; the keys sort differently. */
export const emailTemplates: readonly EmailTemplateDocument[] = [
  emailTemplate("booking-received", true),
  emailTemplate("release-copy", true),
  emailTemplate("new-booking-request", false),
];

const referrer = (id: string, name: string): ReferrerDocument => ({
  id,
  type: "referrer",
  name,
  contact: "referrer@example.com",
  code: `CODE-${id.toUpperCase()}`,
  sharePercent: 10,
  active: true,
  updatedAt,
});

/** In name order, ignoring case; the ids sort the other way round. */
export const referrers: readonly ReferrerDocument[] = [
  referrer("referrer-3", "alice Sample"),
  referrer("referrer-2", "Bob Sample"),
  referrer("referrer-1", "Carol Sample"),
];

/** The same name, in id order. */
export const tiedReferrers: readonly ReferrerDocument[] = [
  referrer("referrer-tied-0", "Dan Sample"),
  referrer("referrer-tied-1", "Dan Sample"),
];

const share = (
  id: string,
  referrerId: string,
  earnedAt: string,
): ReferralShareDocument => ({
  id,
  type: "referralShare",
  referrerId,
  bookingId: `booking-${id}`,
  amountCents: 1500,
  earnedAt,
  updatedAt: earnedAt,
});

/** Of `referrer-1`, newest first; the ids sort the other way round. */
export const referralShares: readonly ReferralShareDocument[] = [
  share("share-1", "referrer-1", "2026-12-03T10:00:00.000Z"),
  share("share-2", "referrer-1", "2026-12-02T10:00:00.000Z"),
  share("share-3", "referrer-1", "2026-12-01T10:00:00.000Z"),
];

/** Of another referrer. */
export const otherReferralShare = share(
  "share-other",
  "referrer-2",
  "2026-12-04T10:00:00.000Z",
);

const payout = (
  id: string,
  referrerId: string,
  paidAt: string,
  updatedAt: string,
): PayoutDocument => ({
  id,
  type: "payout",
  referrerId,
  amountCents: 1000,
  paidAt,
  note: "By check",
  updatedAt,
});

/** Of `referrer-1`, newest first: by day paid, then by when recorded. */
export const payouts: readonly PayoutDocument[] = [
  payout("payout-1", "referrer-1", "2026-12-04", "2026-12-04T09:00:00.000Z"),
  payout("payout-3", "referrer-1", "2026-12-03", "2026-12-04T11:00:00.000Z"),
  payout("payout-2", "referrer-1", "2026-12-03", "2026-12-04T10:00:00.000Z"),
];

/** Of another referrer. */
export const otherPayout = payout(
  "payout-other",
  "referrer-2",
  "2026-12-05",
  "2026-12-05T09:00:00.000Z",
);

const booking = (
  id: string,
  createdAt: string,
  fingerprint: string,
  referrerId?: string,
): BookingDocument => ({
  id,
  type: "booking",
  client: { name: "Sample Client", email: "client@example.com", phone: "555" },
  pets: [{ name: "Rex", breed: "Lab", age: "3" }],
  childrenFirstNames: [],
  otherAdults: [],
  location: "Buffalo Grove",
  preferredTimes: [],
  preferredChoices: [{ date: "2026-12-30", band: "morning" }],
  serviceId: "service-1",
  terms: {
    serviceId: "service-1",
    name: { en: "Standard session", es: "Sesion estandar" },
    sessionMinutes: 60,
    photoCount: 10,
    priceCents: 20000,
    depositCents: 2000,
    extraPhotoCents: 1500,
    referralDiscountPercent: 0,
    deliveryDays: 14,
  },
  ...(referrerId === undefined
    ? {}
    : { referral: { referrerId, discountPercent: 10 } }),
  language: "en",
  status: "requested",
  reschedules: [],
  fingerprint,
  createdAt,
  updatedAt: createdAt,
});

/**
 * Newest first, then by id. Bookings 3 and 2 share a fingerprint; 3 and 1
 * carry referrer-1, and 0 carries referrer-2.
 */
export const bookings: readonly BookingDocument[] = [
  booking("booking-3", "2026-12-10T12:00:00.000Z", "fp-a", "referrer-1"),
  booking("booking-2", "2026-12-10T11:00:00.000Z", "fp-a"),
  booking("booking-0", "2026-12-10T10:00:00.000Z", "fp-c", "referrer-2"),
  booking("booking-1", "2026-12-10T10:00:00.000Z", "fp-b", "referrer-1"),
];

const release = (
  id: string,
  bookingId: string,
  signedAt: string,
): ReleaseDocument => ({
  id,
  type: "release",
  bookingId,
  signer: {
    name: "Sample Signer",
    email: "signer@example.com",
    role: "client",
  },
  choice: "pet_only",
  partnerSharing: { share: false },
  rulesAccepted: true,
  signedAt,
  textVersion: "1.0",
  rulesTextVersion: "1.0",
  signedCopyBlob: `${id}.pdf`,
  changes: [],
  updatedAt: signedAt,
});

/** Oldest signed first, then by id. Releases 1 and 2 belong to booking-a. */
export const releases: readonly ReleaseDocument[] = [
  release("release-1", "booking-a", "2026-12-10T10:00:00.000Z"),
  release("release-2", "booking-a", "2026-12-10T11:00:00.000Z"),
  release("release-3", "booking-b", "2026-12-10T10:30:00.000Z"),
];

const signatureRequest = (
  id: string,
  bookingId: string,
  createdAt: string,
): SignatureRequestDocument => ({
  id,
  type: "signatureRequest",
  bookingId,
  adult: { name: "Sample Adult", email: "adult@example.com" },
  tokenHash: `hash-${id}`,
  status: "pending",
  createdAt,
  updatedAt: createdAt,
});

/** Oldest first, then by id. Requests 1 and 2 belong to booking-a. */
export const signatureRequests: readonly SignatureRequestDocument[] = [
  signatureRequest("request-1", "booking-a", "2026-12-10T10:00:00.000Z"),
  signatureRequest("request-2", "booking-a", "2026-12-10T10:00:00.000Z"),
  signatureRequest("request-3", "booking-b", "2026-12-10T09:00:00.000Z"),
];

const payment = (
  id: string,
  bookingId: string,
  createdAt: string,
  sessionId: string,
  eventId: string,
): PaymentDocument => ({
  id,
  type: "payment",
  bookingId,
  kind: "deposit",
  stripeCheckoutSessionId: sessionId,
  stripeEventIds: [eventId],
  amountCents: 2000,
  status: "succeeded",
  at: createdAt,
  createdAt,
  updatedAt: createdAt,
});

/** Oldest first, then by id. Payments 1 and 2 belong to booking-a. */
export const payments: readonly PaymentDocument[] = [
  payment(
    "payment-1",
    "booking-a",
    "2026-12-10T10:00:00.000Z",
    "cs_1",
    "evt_1",
  ),
  payment(
    "payment-2",
    "booking-a",
    "2026-12-10T11:00:00.000Z",
    "cs_2",
    "evt_2",
  ),
  payment(
    "payment-3",
    "booking-b",
    "2026-12-10T10:30:00.000Z",
    "cs_3",
    "evt_3",
  ),
];

const photo = (
  id: string,
  bookingId: string,
  uploadedAt: string,
): PhotoDocument => ({
  id,
  type: "photo",
  bookingId,
  fileName: `${id}.jpg`,
  sizeBytes: 1_000_000,
  contentType: "image/jpeg",
  state: "uploading",
  uploadedAt,
  updatedAt: uploadedAt,
  version: 1,
});

/** Oldest upload first, then by id. Photos 1 to 3 belong to booking-a. */
export const photos: readonly PhotoDocument[] = [
  photo("photo-1", "booking-a", "2026-12-10T10:00:00.000Z"),
  photo("photo-2", "booking-a", "2026-12-10T10:00:00.000Z"),
  photo("photo-3", "booking-a", "2026-12-10T11:00:00.000Z"),
  photo("photo-4", "booking-b", "2026-12-10T10:30:00.000Z"),
];

const gallery = (bookingId: string, hash: string): GalleryDocument => ({
  id: `gallery-${bookingId}`,
  type: "gallery",
  bookingId,
  linkTokenHash: hash,
  passwordHash: `password-hash-${hash}`,
  passwordVersion: 1,
  publishedAt: "2026-12-10T10:00:00.000Z",
  closesAt: "2027-02-08T10:00:00.000Z",
  deleteAfter: "2027-03-10T10:00:00.000Z",
  email: { state: "pending" },
  history: [
    { kind: "published", by: "studio", at: "2026-12-10T10:00:00.000Z" },
  ],
  updatedAt: "2026-12-10T10:00:00.000Z",
  version: 1,
});

/** Two galleries, one per booking, each with its own link token hash. */
export const galleries: readonly GalleryDocument[] = [
  gallery("booking-a", "hash-a"),
  gallery("booking-b", "hash-b"),
];

const order = (bookingId: string, sessionId: string): OrderDocument => ({
  id: `order-${bookingId}`,
  type: "order",
  bookingId,
  galleryId: `gallery-${bookingId}`,
  chosenPhotoIds: ["photo-1", "photo-2"],
  status: "awaiting_payment",
  frozen: {
    photoIds: ["photo-1", "photo-2"],
    includedCount: 1,
    extraCount: 1,
    totals: {
      serviceCents: 20000,
      referralDiscountCents: 0,
      depositCreditedCents: 2000,
      extrasCents: 2500,
      balanceCents: 20500,
    },
  },
  checkoutSessionId: sessionId,
  checkoutExpiresAt: "2026-12-11T10:30:00.000Z",
  voided: {
    sessionId: `${sessionId}-old`,
    frozen: {
      photoIds: ["photo-1"],
      includedCount: 1,
      extraCount: 0,
      totals: {
        serviceCents: 20000,
        referralDiscountCents: 0,
        depositCreditedCents: 2000,
        extrasCents: 0,
        balanceCents: 18000,
      },
    },
  },
  history: [{ kind: "frozen", at: "2026-12-11T10:00:00.000Z" }],
  updatedAt: "2026-12-11T10:00:00.000Z",
  version: 1,
});

/** Two orders, one per booking, each with its own Checkout Session. */
export const orders: readonly OrderDocument[] = [
  order("booking-a", "cs_a"),
  order("booking-b", "cs_b"),
];

const review = (bookingId: string, hash: string): ReviewDocument => ({
  id: `review-${bookingId}`,
  type: "review",
  bookingId,
  language: "en",
  invitationTokenHash: hash,
  invitation: { sentAt: "2026-12-12T10:00:00.000Z" },
  status: "invited",
  createdAt: "2026-12-12T10:00:00.000Z",
  updatedAt: "2026-12-12T10:00:00.000Z",
  version: 1,
});

/** Two reviews, one per booking, each with its own token hash. */
export const reviews: readonly ReviewDocument[] = [
  review("booking-a", "hash-a"),
  review("booking-b", "hash-b"),
];
