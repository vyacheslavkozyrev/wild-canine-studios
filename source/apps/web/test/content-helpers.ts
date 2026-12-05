import {
  PRICING_SETTINGS_ID,
  type PricingSettings,
  type Service,
  type StudioSettingsDocument,
} from "@wcs/core";
import {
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

/** Fresh repositories with the launch content, read by the pages. */
export async function setLaunchContent(): Promise<Repositories> {
  const repositories = createMemoryRepositories();
  await seedContent(repositories, now);
  setContentRepositories(repositories);
  return repositories;
}

/** The launch content with these studio settings, services or pricing
 * settings in place of the launch ones. */
export async function setCatalogContent(content: {
  readonly studio?: StudioSettingsDocument;
  readonly services?: readonly Service[];
  readonly pricing?: PricingSettings;
}): Promise<void> {
  const launch = await setLaunchContent();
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
  if (content.services !== undefined) {
    const services = createMemoryServiceRepository();
    for (const service of content.services) {
      await services.put({ ...service, type: "service", updatedAt: now });
    }
    setContentRepositories({ ...launch, services });
  }
}
