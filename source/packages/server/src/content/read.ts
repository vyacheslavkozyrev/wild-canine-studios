import {
  currentPolicyVersion,
  publishedPhotos,
  type PortfolioFilterChoice,
  type PortfolioFilterItem,
  type PageTextDocument,
  type PageTextId,
  type PolicyId,
  type PolicyVersionDocument,
  type PortfolioPhotoDocument,
  type PricingSettingsDocument,
  type ServiceDocument,
  type StudioSettingsDocument,
} from "@wcs/core";
import type { Repositories } from "../repositories/types.js";
import {
  fail,
  guarded,
  required,
  type ReadError,
  type ReadResult,
} from "./read-result.js";
import {
  createPublicHolidayReader,
  type PublicHolidayReader,
} from "./holiday-read.js";
import {
  createPublicReferralReader,
  type PublicReferralReader,
} from "./referral-read.js";

// The read functions of the public content (F-07 AC-011, AC-017; architecture
// decision 30): the only readers of the repositories besides the admin read
// functions, the change functions and the seed script. Each returns the data
// or a typed error, and never throws: a repository that throws is reported as
// `unavailable`.

export type { ReadError, ReadResult };

export interface ContentReader
  extends PublicHolidayReader, PublicReferralReader {
  studioSettings(): Promise<ReadResult<StudioSettingsDocument>>;
  pageText(id: PageTextId): Promise<ReadResult<PageTextDocument>>;
  /** The one published version of a policy. */
  currentPolicyVersion(
    id: PolicyId,
  ): Promise<ReadResult<PolicyVersionDocument>>;
  /** A published or retired version; a draft is `not_found`. */
  policyVersion(
    id: PolicyId,
    version: string,
  ): Promise<ReadResult<PolicyVersionDocument>>;
  /** The active services, in their sort order. */
  activeServices(): Promise<ReadResult<readonly ServiceDocument[]>>;
  pricingSettings(): Promise<ReadResult<PricingSettingsDocument>>;
  /** The published best photos, in their order (the home page's). */
  featuredPhotos(): Promise<ReadResult<readonly PortfolioPhotoDocument[]>>;
  /** The published photos in order, of one filter or all (F-10 AC-010). */
  portfolioPhotos(
    filter?: PortfolioFilterChoice,
  ): Promise<ReadResult<readonly PortfolioPhotoDocument[]>>;
  /**
   * The portfolio filters, in order (F-31 AC-005). A list that is not stored
   * is `not_found`; the page shows the unavailable state. Cached by the pages
   * under the portfolio tag.
   */
  portfolioFilters(): Promise<ReadResult<readonly PortfolioFilterItem[]>>;
  /**
   * The version a signature records (F-15): the current published version of
   * the policy, one for both languages.
   */
  policyVersionForSignature(id: PolicyId): Promise<ReadResult<string>>;
}

export function createContentReader(repositories: Repositories): ContentReader {
  const { policyVersions } = repositories;

  const currentPolicy = async (
    id: PolicyId,
  ): Promise<ReadResult<PolicyVersionDocument>> => {
    const versions = await guarded("policyVersion", () =>
      policyVersions.list(id),
    );
    if (!versions.ok) return versions;
    const current = currentPolicyVersion(versions.value);
    // Two published versions of one policy is a broken store, not a choice.
    if (!current.ok) return fail("invalid_document", "policyVersion");
    if (current.value === undefined) return fail("not_found", "policyVersion");
    return { ok: true, value: current.value };
  };

  return {
    ...createPublicHolidayReader(repositories),
    ...createPublicReferralReader(repositories),
    studioSettings: () =>
      required("studioSettings", () => repositories.studioSettings.get()),
    pageText: (id) =>
      required("pageText", () => repositories.pageTexts.get(id)),
    currentPolicyVersion: currentPolicy,
    policyVersion: async (id, version) => {
      const result = await required("policyVersion", () =>
        policyVersions.get(id, version),
      );
      if (result.ok && result.value.status === "draft") {
        return fail("not_found", "policyVersion");
      }
      return result;
    },
    activeServices: async () => {
      const result = await guarded("service", () =>
        repositories.services.list(),
      );
      if (!result.ok) return result;
      return { ok: true, value: result.value.filter((s) => s.active) };
    },
    pricingSettings: () =>
      required("pricingSettings", () => repositories.pricingSettings.get()),
    featuredPhotos: async () => {
      const result = await guarded("portfolioPhoto", () =>
        repositories.portfolioPhotos.list(),
      );
      if (!result.ok) return result;
      return {
        ok: true,
        value: result.value.filter((p) => p.published && p.bestPhoto),
      };
    },
    portfolioPhotos: async (filter = "all") => {
      const result = await guarded("portfolioPhoto", () =>
        repositories.portfolioPhotos.list(),
      );
      if (!result.ok) return result;
      return { ok: true, value: publishedPhotos(result.value, filter) };
    },
    portfolioFilters: async () => {
      const result = await required("portfolioFilters", () =>
        repositories.portfolioFilters.get(),
      );
      return result.ok ? { ok: true, value: result.value.filters } : result;
    },
    policyVersionForSignature: async (id) => {
      const result = await currentPolicy(id);
      return result.ok ? { ok: true, value: result.value.version } : result;
    },
  };
}
