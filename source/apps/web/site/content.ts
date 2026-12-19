import type { PageTextId, PolicyId, PolicyVersionDocument } from "@wcs/core";
import {
  bookingFormData,
  CATALOG_TAG,
  HOLIDAY_TAG,
  createAdminContentReader,
  createAdminPortfolioImageReader,
  listReviews,
  readDashboard,
  readSessions,
  type SessionsResult,
  reviewsWaitingCount,
  createContentReader,
  createEmailTemplateReader,
  createPortfolioImageReader,
  createPortfolioImageStore,
  pageTag,
  policyTag,
  PORTFOLIO_TAG,
  readPublishedReviews,
  repositoriesFromEnv,
  REVIEWS_TAG,
  STUDIO_TAG,
  type BookingFormResult,
  type AdminReviewList,
  type DashboardResult,
  type ContentReader,
  type PortfolioImageResult,
  type PortfolioImageStore,
  type PublishedReviews,
  type PublicHolidayOffer,
  type ReferrerDetail,
  type ReadError,
  type ReadResult,
  type Repositories,
} from "@wcs/server";
import { unstable_cache } from "next/cache";

// The pages' access to the content (F-07 AC-019, AC-020, AC-033; architecture
// decision 30): the server's read functions, each cached with the tags its
// change functions revalidate and an expiry of one hour, so a document edited
// directly in the database shows within the hour (D8). In development
// (`next dev`) nothing is cached, so such an edit shows on the next reload.
// Server code only. The repositories are built from the environment on the
// first read, never at import, so `next build` needs no `COSMOS_*` variable.

let repositories: Repositories | undefined;
let reader: ContentReader | undefined;

/** Reads from `stored` from now on (the tests' in-memory ones). */
export function setContentRepositories(stored: Repositories): void {
  repositories = stored;
  reader = createContentReader(stored);
}

/** The repositories the pages and the admin routes share (F-08 AC-042). */
export function contentRepositories(): Repositories {
  repositories ??= repositoriesFromEnv(process.env).repositories;
  return repositories;
}

function contentReader(): ContentReader {
  reader ??= createContentReader(contentRepositories());
  return reader;
}

/** A read that failed; the page's error boundary shows the error page. */
export class ContentReadError extends Error {
  constructor(readonly error: ReadError) {
    super(`content read failed: ${error.documentType} ${error.code}`);
    this.name = "ContentReadError";
  }
}

/**
 * The value, or a throw: `unstable_cache` keeps no thrown result, so the next
 * request reads again. The log line names the document type and the code
 * only, never content, a key or the endpoint.
 */
async function valueOf<T>(read: Promise<ReadResult<T>>): Promise<T> {
  const result = await read;
  if (result.ok) return result.value;
  const failure = new ContentReadError(result.error);
  console.error(failure.message);
  throw failure;
}

/** Seconds a cached read is kept before the database is read again (D8). */
const CONTENT_REVALIDATE_SECONDS = 3600;

/**
 * A read function of the reader, cached under its name, arguments and tags;
 * read fresh on every call in development (`next dev`). A production build
 * and its image run with `NODE_ENV` set to `production`, so they always cache.
 */
function cached<Args extends string[], T>(
  name: string,
  tags: (...args: Args) => string[],
  read: (reader: ContentReader, ...args: Args) => Promise<ReadResult<T>>,
): (...args: Args) => Promise<T> {
  return (...args) =>
    cachedRead(name, args, tags(...args), async () =>
      valueOf(read(contentReader(), ...args)),
    );
}

function cachedRead<T>(
  name: string,
  args: string[],
  tags: string[],
  readNow: () => Promise<T>,
): Promise<T> {
  if (process.env.NODE_ENV === "development") return readNow();
  return unstable_cache(readNow, ["content", name, ...args], {
    tags,
    revalidate: CONTENT_REVALIDATE_SECONDS,
  })();
}

/** The studio settings as stored now, never cached: the admin form edits
 * them (F-08 AC-026, AC-044). */
export const storedStudioSettings = () =>
  valueOf(contentReader().studioSettings());

/** The page texts' last changes, read fresh for the admin (F-08 AC-030). */
export const storedPageTexts = () =>
  valueOf(createAdminContentReader(contentRepositories()).pageTexts());

/** The eight policies, read fresh for the admin (F-08 AC-033). */
export const storedPolicies = () =>
  valueOf(createAdminContentReader(contentRepositories()).policies());

/** Every version of a policy, drafts included, newest first (AC-033). */
export const storedPolicyVersions = (id: PolicyId) =>
  valueOf(createAdminContentReader(contentRepositories()).policyVersions(id));

/** Every service, active and inactive, in sort order, read fresh for the
 * admin (F-11 AC-004). */
export const storedServices = () =>
  valueOf(createAdminContentReader(contentRepositories()).services());

/** Every portfolio photo with its source, published or not, in order, read
 * fresh for the admin (F-10 AC-018). */
export const storedPortfolioPhotos = () =>
  valueOf(createAdminContentReader(contentRepositories()).portfolioPhotos());

/** The portfolio filters in order, each with its English and Spanish names
 * and the number of photos that use it, published or not, read fresh for the
 * admin (F-31 AC-006). */
export const storedPortfolioFilters = () =>
  valueOf(createAdminContentReader(contentRepositories()).portfolioFilters());

/** Every holiday date, published or not, in date order, read fresh for the
 * admin (F-12 AC-007). */
export const storedHolidayDates = () =>
  valueOf(createAdminContentReader(contentRepositories()).holidayDates());

/** Every referrer in name order with earned, paid and owed, read fresh for
 * the admin (F-13 AC-008). A total that cannot be added up (`invalid_amount`)
 * fails the list like an unreadable one: no partial data (AC-011). */
export async function storedReferrers() {
  const result = await createAdminContentReader(
    contentRepositories(),
  ).referrers();
  if (result.ok) return result.value;
  const failure = new ContentReadError(
    result.error.code === "invalid_amount"
      ? { code: "unavailable", documentType: "referrer" }
      : result.error,
  );
  console.error(failure.message);
  throw failure;
}

/** One referrer with their referred bookings, shares and payouts, read fresh
 * for the admin (F-13 AC-009, AC-010, AC-011): `not_found` for an id not
 * stored, `cannot_compute` when the stored amounts cannot be added up; an
 * unreadable store throws a `ContentReadError`. */
export async function storedReferrer(
  id: string,
): Promise<
  | { readonly status: "found"; readonly detail: ReferrerDetail }
  | { readonly status: "not_found" }
  | { readonly status: "cannot_compute" }
> {
  const result = await createAdminContentReader(contentRepositories()).referrer(
    id,
  );
  if (result.ok) return { status: "found", detail: result.value };
  if (result.error.code === "invalid_amount") {
    return { status: "cannot_compute" };
  }
  if (result.error.code === "not_found") return { status: "not_found" };
  const failure = new ContentReadError(result.error);
  console.error(failure.message);
  throw failure;
}

/** The pricing settings as stored now, read fresh for the admin (F-11
 * AC-017). */
export const storedPricingSettings = () =>
  valueOf(createAdminContentReader(contentRepositories()).pricingSettings());

/** A page text, read fresh for the admin's editor (AC-031). */
export const storedPageText = (id: PageTextId) =>
  valueOf(contentReader().pageText(id));

export const studioSettings = cached(
  "studioSettings",
  () => [STUDIO_TAG],
  (r) => r.studioSettings(),
);

export const pageText = cached(
  "pageText",
  (id: PageTextId) => [pageTag(id)],
  (r, id) => r.pageText(id),
);

/** A `not_found` read as `null`: a document a page may lack. */
function orNull<T>(result: ReadResult<T>): ReadResult<T | null> {
  if (!result.ok && result.error.code === "not_found") {
    return { ok: true, value: null };
  }
  return result;
}

/** The current published version of a policy, or `null` when none is
 * published (the page answers 404, AC-016); any other failure is thrown. */
export const publishedPolicyVersion = cached(
  "publishedPolicyVersion",
  (id: PolicyId) => [policyTag(id)],
  async (r, id) => orNull(await r.currentPolicyVersion(id)),
);

/** A published or retired version of a policy, or `null` when it is missing
 * or a draft (the endpoint answers 404, F-07 AC-021). */
export const policyVersion = cached<
  [PolicyId, string],
  PolicyVersionDocument | null
>(
  "policyVersion",
  (id) => [policyTag(id)],
  async (r, id, version) => orNull(await r.policyVersion(id, version)),
);

/** The published reviews with their average (F-22 AC-037), cached under the
 * reviews tag that publish and remove revalidate. A failed read throws: an
 * earlier cached page keeps being served, an uncached one answers with the
 * site's error page (decision 30 D5). */
export function publishedReviewList(): Promise<PublishedReviews> {
  return cachedRead("publishedReviews", [], [REVIEWS_TAG], async () =>
    valueOf(readPublishedReviews(contentRepositories())),
  );
}

/** Every review for the admin Reviews page, read fresh (F-22 AC-022); a
 * failed read throws. */
export function storedAdminReviews(): Promise<AdminReviewList> {
  return valueOf(listReviews(contentRepositories()));
}

/** The admin dashboard's panels, read fresh with the clock the page passes
 * in (F-23 AC-031); a caller that is not the admin gets `forbidden`. */
export function storedDashboard(
  isAdmin: boolean,
  now: Date,
): Promise<DashboardResult> {
  return readDashboard({ repositories: contentRepositories(), isAdmin, now });
}

/** The sessions of one month for the admin Sessions page, read fresh with
 * the clock the page passes in (F-34 AC-017); a caller that is not the admin
 * gets `forbidden`. */
export function storedSessions(
  isAdmin: boolean,
  month: unknown,
  now: Date,
): Promise<SessionsResult> {
  return readSessions({
    repositories: contentRepositories(),
    isAdmin,
    month,
    now,
  });
}

/** The count of reviews waiting for a check, for the navigation badge
 * (F-22 AC-027), or `null` when it can't be read: the frame then shows no
 * badge and the page still opens. */
export async function storedReviewsWaiting(): Promise<number | null> {
  try {
    const result = await reviewsWaitingCount(contentRepositories());
    return result.ok ? result.value : null;
  } catch {
    return null;
  }
}

export const activeServices = cached(
  "activeServices",
  () => [CATALOG_TAG],
  (r) => r.activeServices(),
);

export const pricingSettings = cached(
  "pricingSettings",
  () => [CATALOG_TAG],
  (r) => r.pricingSettings(),
);

export const featuredPhotos = cached(
  "featuredPhotos",
  () => [PORTFOLIO_TAG],
  (r) => r.featuredPhotos(),
);

/** The published photos in order (F-10 AC-010); the page filters them. */
export const portfolioPhotos = cached(
  "portfolioPhotos",
  () => [PORTFOLIO_TAG],
  (r) => r.portfolioPhotos(),
);

/** The portfolio filters in order with their names (F-31 AC-015), cached
 * under the portfolio tag; the admin reads them fresh with
 * `storedPortfolioFilters`. */
export const portfolioFilters = cached(
  "portfolioFilters",
  () => [PORTFOLIO_TAG],
  (r) => r.portfolioFilters(),
);

const currentOffer = cached(
  "holidayOffer",
  () => [HOLIDAY_TAG],
  (r) => r.currentHolidayOffer(new Date()),
);

/**
 * The current holiday offer for the public pages (F-12 AC-019, AC-022), or
 * `null` when there is none or the dates cannot be read: the pages then render
 * without the band and without an error. The failure is logged by the read
 * (document type and code only).
 */
export async function holidayOffer(): Promise<PublicHolidayOffer | null> {
  try {
    return await currentOffer();
  } catch {
    return null;
  }
}

/**
 * The data of the booking form (F-14 AC-002, AC-004), read fresh on every
 * request, never cached: the free holiday slots must be current. An unreadable
 * store is `{ ok: false }`, never a throw; the page shows the error.
 */
export function bookingForm(): Promise<BookingFormResult> {
  return bookingFormData(contentRepositories(), new Date());
}

let imageStore: PortfolioImageStore | undefined;

/** Reads the photo files from `store` from now on (the tests' in-memory one). */
export function setPortfolioImageStore(store: PortfolioImageStore): void {
  imageStore = store;
}

/**
 * The store of the photo files, built from the environment on first use,
 * never at import; one that cannot be built is a throw.
 */
export async function portfolioImageStoreInUse(): Promise<PortfolioImageStore> {
  imageStore ??= await createPortfolioImageStore(process.env);
  return imageStore;
}

/**
 * The bytes of a published photo's web size or thumbnail for its current image
 * version (F-10 AC-008). The store is built from the environment on the first
 * read, never at import; a store that cannot be built is `unavailable`.
 */
export async function portfolioImage(
  id: string,
  size: string,
  version: string,
): Promise<PortfolioImageResult> {
  let store: PortfolioImageStore;
  try {
    store = await portfolioImageStoreInUse();
  } catch {
    return { ok: false, error: { code: "unavailable" } };
  }
  return createPortfolioImageReader(contentRepositories(), store)(
    id,
    size,
    version,
  );
}

/**
 * The bytes of any photo's web size or thumbnail, published or not, for the
 * admin (F-10 AC-018); the same failures as `portfolioImage`.
 */
export async function adminPortfolioImage(
  id: string,
  size: string,
  version: string,
): Promise<PortfolioImageResult> {
  let store: PortfolioImageStore;
  try {
    store = await portfolioImageStoreInUse();
  } catch {
    return { ok: false, error: { code: "unavailable" } };
  }
  return createAdminPortfolioImageReader(contentRepositories(), store)(
    id,
    size,
    version,
  );
}

/** Every email template, in the order of the message catalog, read fresh for
 * the admin (F-09 AC-026); an unreadable store throws a `ContentReadError`,
 * never a partial list (AC-030). */
export const storedEmailTemplates = () =>
  valueOf(
    createEmailTemplateReader(contentRepositories()).readEmailTemplates(),
  );
