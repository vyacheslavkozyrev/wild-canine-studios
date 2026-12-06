import type { PageTextId, PolicyId, PolicyVersionDocument } from "@wcs/core";
import {
  CATALOG_TAG,
  createContentReader,
  pageTag,
  policyTag,
  PORTFOLIO_TAG,
  repositoriesFromEnv,
  STUDIO_TAG,
  type ContentReader,
  type ReadError,
  type ReadResult,
  type Repositories,
} from "@wcs/server";
import { unstable_cache } from "next/cache";

// The pages' access to the content (F-07 AC-019, AC-020; architecture
// decision 30): the server's read functions, each cached with the tags its
// change functions revalidate. Server code only. The repositories are built
// from the environment on the first read, never at import, so `next build`
// needs no `COSMOS_*` variable.

let reader: ContentReader | undefined;

/** Reads from `repositories` from now on (the tests' in-memory ones). */
export function setContentRepositories(repositories: Repositories): void {
  reader = createContentReader(repositories);
}

function contentReader(): ContentReader {
  reader ??= createContentReader(repositoriesFromEnv(process.env).repositories);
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

/** A read function of the reader, cached under its name, arguments and tags. */
function cached<Args extends string[], T>(
  name: string,
  tags: (...args: Args) => string[],
  read: (reader: ContentReader, ...args: Args) => Promise<ReadResult<T>>,
): (...args: Args) => Promise<T> {
  return (...args) =>
    unstable_cache(
      async () => valueOf(read(contentReader(), ...args)),
      ["content", name, ...args],
      { tags: tags(...args) },
    )();
}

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
