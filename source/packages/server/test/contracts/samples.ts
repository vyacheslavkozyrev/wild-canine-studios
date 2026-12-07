import {
  DEFAULT_PRICING_SETTINGS,
  LAUNCH_SERVICES,
  PAGE_TEXT_IDS,
  PRICING_SETTINGS_ID,
  STUDIO_SETTINGS_ID,
  type PageTextDocument,
  type PortfolioPhotoDocument,
  type PricingSettingsDocument,
  type ServiceDocument,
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
    imagePath: `/portfolio/photo-${String(n)}.jpg`,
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
