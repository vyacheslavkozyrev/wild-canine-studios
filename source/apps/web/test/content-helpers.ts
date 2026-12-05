import {
  PRICING_SETTINGS_ID,
  type PageTextId,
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
import type { Locale } from "../i18n/routing";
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

/** The launch content with the page text `id` in `locale` changed by
 * `edit`, which gets the launch text. */
export async function setPageText(
  id: PageTextId,
  locale: Locale,
  edit: (launch: string) => string,
): Promise<void> {
  const repositories = await setLaunchContent();
  const found = await repositories.pageTexts.get(id);
  if (!found.ok || found.value === null) {
    throw new Error(`the launch content has no "${id}" page text`);
  }
  const { body } = found.value;
  const put = await repositories.pageTexts.put({
    ...found.value,
    body: { ...body, [locale]: edit(body[locale]) },
  });
  if (!put.ok) {
    throw new Error(`the "${id}" page text was refused: ${put.error.code}`);
  }
}

/** A repository of the catalog or the portfolio whose every call fails with
 * `code`, to put in place of the launch one (F-07 AC-022). */
export function failingRead(
  name: "services" | "pricingSettings" | "portfolioPhotos",
  code: "unavailable" | "invalid_document",
): Partial<Repositories> {
  const documentType = {
    services: "service",
    pricingSettings: "pricingSettings",
    portfolioPhotos: "portfolioPhoto",
  } as const;
  const error = { code, documentType: documentType[name] };
  const failed = () => Promise.resolve({ ok: false as const, error });
  const repository = { get: failed, list: failed, put: failed };
  if (name === "services") return { services: repository };
  if (name === "pricingSettings") return { pricingSettings: repository };
  return { portfolioPhotos: repository };
}
