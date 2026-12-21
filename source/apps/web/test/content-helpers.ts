import { PLACEHOLDER } from "../components/policy/policy-placeholders";
import {
  buildHolidayDate,
  PRICING_SETTINGS_ID,
  type PageTextId,
  type PortfolioFilterItem,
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
import { fillValueFields, type ValueFields } from "../site/value-fields";

// The web tests' content (F-07 AC-015): in-memory launch documents.
const now = "2026-12-05T10:00:00.000Z";
const launch = launchDocuments(now);

/** The launch studio settings, as the seed stores them. */
export const launchStudio: StudioSettingsDocument = launch.studioSettings;

/** The launch best photos, as the seed stores them. */
export const launchPhotos: readonly PortfolioPhotoDocument[] =
  launch.portfolioPhotos;

/** The seed text `<locale>/<name>` (`faq`, `policies/release`) with its
 * value fields filled, as its page shows it. */
export function seedText(
  locale: Locale,
  name: string,
  values: ValueFields,
): string {
  const page = launch.pageTexts.find((text) => text.id === name);
  const policy = launch.policyVersions.find(
    (version) => `policies/${version.policyId}` === name,
  );
  const body = (page ?? policy)?.body[locale];
  if (body === undefined) {
    throw new Error(`the seed data has no "${locale}/${name}" text`);
  }
  // A studio phone and Instagram handle not given show their placeholder marks,
  // as the policy pages do while the studio settings have none.
  return fillValueFields(
    body,
    {
      ...values,
      phone: values.phone?.trim() ? values.phone : PLACEHOLDER[locale].phone,
      instagram: values.instagram?.trim()
        ? values.instagram
        : PLACEHOLDER[locale].instagram,
    },
    `${locale}/${name}.md`,
  );
}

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
  /** Gets the launch filter list and returns the list to store (F-31). */
  readonly filters?: (
    launch: readonly PortfolioFilterItem[],
  ) => PortfolioFilterItem[];
}): Promise<void> {
  const launch = await setLaunchContent();
  if (content.filters !== undefined) {
    const list = await launch.portfolioFilters.get();
    if (!list.ok || list.value === null) {
      throw new Error("the launch content has the filter list");
    }
    await launch.portfolioFilters.put({
      ...list.value,
      filters: content.filters(list.value.filters),
    });
  }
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
  if (name === "services") {
    return { services: { ...repository, replaceAll: failed } };
  }
  if (name === "pricingSettings") return { pricingSettings: repository };
  return { portfolioPhotos: { ...repository, delete: failed } };
}

/** The launch content with these holiday dates stored (F-12), or, with
 * `unreadable`, a holiday repository whose every call fails. */
export async function setHolidayContent(
  dates: readonly {
    id: string;
    date: string;
    published: boolean;
    windows?: { startTime: string; endTime: string }[];
  }[],
  unreadable = false,
): Promise<void> {
  const launch = await setLaunchContent();
  if (unreadable) {
    setContentRepositories({ ...launch, ...failingHolidayDates() });
    return;
  }
  for (const input of dates) {
    const built = buildHolidayDate({
      id: input.id,
      date: input.date,
      published: input.published,
      deliveryDate: "2026-12-19",
      windows: input.windows ?? twentyMinuteWindows("10:00", "14:00"),
    });
    if (!built.ok) throw new Error("no holiday date");
    await launch.holidayDates.put({
      ...built.value,
      type: "holidayDate",
      version: 0,
      updatedAt: now,
    });
  }
}

/** A holiday repository whose every call fails (F-12 AC-022). */
export function failingHolidayDates(): Pick<Repositories, "holidayDates"> {
  const failed = () =>
    Promise.resolve({
      ok: false as const,
      error: {
        code: "unavailable" as const,
        documentType: "holidayDate" as const,
      },
    });
  return {
    holidayDates: {
      get: failed,
      list: failed,
      put: failed,
      putIfVersion: failed,
      delete: failed,
    },
  };
}

/** Back-to-back 20-minute windows from `startTime` up to `endTime`. */
export function twentyMinuteWindows(
  startTime: string,
  endTime: string,
): { startTime: string; endTime: string }[] {
  const minutes = (time: string) =>
    Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  const clock = (total: number) =>
    `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  const windows: { startTime: string; endTime: string }[] = [];
  for (let at = minutes(startTime); at + 20 <= minutes(endTime); at += 20) {
    windows.push({ startTime: clock(at), endTime: clock(at + 20) });
  }
  return windows;
}
