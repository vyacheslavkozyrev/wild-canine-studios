import {
  PRICING_SETTINGS_ID,
  type PortfolioPhotoDocument,
  type PricingSettings,
  type Service,
  type StudioSettingsDocument,
} from "@wcs/core";
import {
  createMemoryPortfolioPhotoRepository,
  createMemoryRepositories,
  createMemoryServiceRepository,
  launchDocuments,
  seedContent,
  type Repositories,
} from "@wcs/server";
import { setContentRepositories } from "../site/content";

// The web tests' content (F-07 AC-015): in-memory launch documents.
const now = "2026-12-05T10:00:00.000Z";

/** The launch studio settings, as the seed stores them. */
export const launchStudio: StudioSettingsDocument =
  launchDocuments(now).studioSettings;

/** The launch best photos, as the seed stores them. */
export const launchPhotos: readonly PortfolioPhotoDocument[] =
  launchDocuments(now).portfolioPhotos;

/** Fresh repositories with the launch content, read by the pages. */
export async function setLaunchContent(): Promise<Repositories> {
  const repositories = createMemoryRepositories();
  await seedContent(repositories, now);
  setContentRepositories(repositories);
  return repositories;
}

/** The launch content with these studio settings, services, pricing settings
 * or photos in place of the launch ones; the photos keep the given order. */
export async function setCatalogContent(content: {
  readonly studio?: StudioSettingsDocument;
  readonly services?: readonly Service[];
  readonly pricing?: PricingSettings;
  readonly photos?: readonly PortfolioPhotoDocument[];
}): Promise<void> {
  const launch = await setLaunchContent();
  const services = createMemoryServiceRepository();
  const portfolioPhotos = createMemoryPortfolioPhotoRepository();
  for (const service of content.services ?? []) {
    await services.put({ ...service, type: "service", updatedAt: now });
  }
  for (const [index, photo] of (content.photos ?? []).entries()) {
    await portfolioPhotos.put({ ...photo, order: index + 1 });
  }
  if (content.studio !== undefined) {
    await launch.studioSettings.put(content.studio);
  }
  if (content.pricing !== undefined) {
    await launch.pricingSettings.put({
      ...content.pricing,
      id: PRICING_SETTINGS_ID,
      type: "pricingSettings",
      updatedAt: now,
    });
  }
  setContentRepositories({
    ...launch,
    ...(content.services && { services }),
    ...(content.photos && { portfolioPhotos }),
  });
}
