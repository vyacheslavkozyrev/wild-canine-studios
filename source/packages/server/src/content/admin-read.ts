import {
  PAGE_TEXT_IDS,
  POLICY_IDS,
  currentPolicyVersion,
  type DocumentTime,
  type PageTextId,
  type PortfolioFilterItem,
  type PolicyId,
  type PolicyVersionDocument,
  type PortfolioPhotoDocument,
  type PricingSettingsDocument,
  type ReleaseChoices,
  type ServiceDocument,
} from "@wcs/core";
import {
  noReleaseReader,
  type ReleaseChoiceReader,
} from "../portfolio/release-reader.js";
import type { Repositories } from "../repositories/types.js";
import {
  createAdminHolidayReader,
  type AdminHolidayReader,
} from "./holiday-read.js";
import {
  createAdminReferralReader,
  type AdminReferralReader,
} from "./referral-read.js";
import { fail, guarded, required, type ReadResult } from "./read-result.js";

// The read functions of the admin area (F-08 AC-040; architecture decision
// 30). Unlike the public read functions, they return drafts: the owner edits
// them. Each returns the data or a typed error (`not_found`, `unavailable`,
// `invalid_document`), like F-07 AC-011, and never throws.

/** A policy as the admin policy list shows it (F-08 AC-033). */
export interface PolicyOverview {
  readonly policyId: PolicyId;
  /** Absent while no version of the policy is published. */
  readonly published?: PolicyVersionDocument;
  /** Absent while the policy has no draft. */
  readonly draft?: PolicyVersionDocument;
}

/** A page text as the admin page list shows it (F-08 AC-030). */
export interface PageTextOverview {
  readonly id: PageTextId;
  readonly updatedAt: DocumentTime;
}

/** Where a portfolio photo came from (F-10 AC-018). */
export type PortfolioPhotoSource =
  | { readonly kind: "direct" }
  | { readonly kind: "session"; readonly release: ReleaseChoices | null };

/** A portfolio photo as the admin list shows it. */
export interface AdminPortfolioPhoto {
  readonly photo: PortfolioPhotoDocument;
  readonly source: PortfolioPhotoSource;
}

/** A portfolio filter with the number of photos that use it (F-31 AC-006). */
export interface AdminPortfolioFilter {
  readonly filter: PortfolioFilterItem;
  readonly photoCount: number;
}

export interface AdminContentReader
  extends AdminHolidayReader, AdminReferralReader {
  /** Every version of one policy, drafts included, newest first. */
  policyVersions(
    id: PolicyId,
  ): Promise<ReadResult<readonly PolicyVersionDocument[]>>;
  /** The eight policies, in the order of `POLICY_IDS`. */
  policies(): Promise<ReadResult<readonly PolicyOverview[]>>;
  /** The six page texts, in the order of `PAGE_TEXT_IDS`. */
  pageTexts(): Promise<ReadResult<readonly PageTextOverview[]>>;
  /** Every service, active and inactive, in sort order (F-11 AC-004). */
  services(): Promise<ReadResult<readonly ServiceDocument[]>>;
  /** The pricing settings as stored now (F-11 AC-017). */
  pricingSettings(): Promise<ReadResult<PricingSettingsDocument>>;
  /** Every photo, published or not, in order, with its source (F-10 AC-018). */
  portfolioPhotos(): Promise<ReadResult<readonly AdminPortfolioPhoto[]>>;
  /** The filters in order, each with its photo count, published or not. */
  portfolioFilters(): Promise<ReadResult<readonly AdminPortfolioFilter[]>>;
}

/** The published and the draft version of one policy's versions. */
function overview(
  policyId: PolicyId,
  versions: readonly PolicyVersionDocument[],
): ReadResult<PolicyOverview> {
  const published = currentPolicyVersion(versions);
  const drafts = versions.filter((version) => version.status === "draft");
  // Two published versions or two drafts of one policy is a broken store.
  if (!published.ok || drafts.length > 1) {
    return fail("invalid_document", "policyVersion");
  }
  const [draft] = drafts;
  return {
    ok: true,
    value: {
      policyId,
      ...(published.value === undefined ? {} : { published: published.value }),
      ...(draft === undefined ? {} : { draft }),
    },
  };
}

export function createAdminContentReader(
  repositories: Repositories,
  releaseReader: ReleaseChoiceReader = noReleaseReader,
): AdminContentReader {
  const { policyVersions, pageTexts, services, pricingSettings } = repositories;

  return {
    ...createAdminHolidayReader(repositories),
    ...createAdminReferralReader(repositories),
    policyVersions: async (id) => {
      const versions = await guarded("policyVersion", () =>
        policyVersions.list(id),
      );
      if (!versions.ok) return versions;
      if (versions.value.length === 0) {
        return fail("not_found", "policyVersion");
      }
      // The repository lists by version, oldest first (`compareVersions`).
      return { ok: true, value: [...versions.value].reverse() };
    },
    policies: async () => {
      const policies: PolicyOverview[] = [];
      for (const policyId of POLICY_IDS) {
        const versions = await guarded("policyVersion", () =>
          policyVersions.list(policyId),
        );
        if (!versions.ok) return versions;
        const policy = overview(policyId, versions.value);
        if (!policy.ok) return policy;
        policies.push(policy.value);
      }
      return { ok: true, value: policies };
    },
    pageTexts: async () => {
      const stored = await guarded("pageText", () => pageTexts.list());
      if (!stored.ok) return stored;
      const pages: PageTextOverview[] = [];
      for (const id of PAGE_TEXT_IDS) {
        const page = stored.value.find((candidate) => candidate.id === id);
        if (page === undefined) return fail("not_found", "pageText");
        pages.push({ id, updatedAt: page.updatedAt });
      }
      return { ok: true, value: pages };
    },
    // The repository lists by sort order, then by id.
    services: () => guarded("service", () => services.list()),
    pricingSettings: () =>
      required("pricingSettings", () => pricingSettings.get()),
    portfolioFilters: async () => {
      const list = await required("portfolioFilters", () =>
        repositories.portfolioFilters.get(),
      );
      if (!list.ok) return list;
      const photos = await guarded("portfolioPhoto", () =>
        repositories.portfolioPhotos.list(),
      );
      if (!photos.ok) return photos;
      return {
        ok: true,
        value: list.value.filters.map((filter) => ({
          filter,
          photoCount: photos.value.filter((photo) =>
            photo.filters.includes(filter.key),
          ).length,
        })),
      };
    },
    // The repository lists by order, then by id.
    portfolioPhotos: async () => {
      const stored = await guarded("portfolioPhoto", () =>
        repositories.portfolioPhotos.list(),
      );
      if (!stored.ok) return stored;
      try {
        const photos: AdminPortfolioPhoto[] = [];
        for (const photo of stored.value) {
          if (photo.sourceBookingId === undefined) {
            photos.push({ photo, source: { kind: "direct" } });
            continue;
          }
          const release = await releaseReader.releaseChoices(
            photo.sourceBookingId,
          );
          photos.push({
            photo,
            source: { kind: "session", release: release ?? null },
          });
        }
        return { ok: true, value: photos };
      } catch {
        return fail("unavailable", "portfolioPhoto");
      }
    },
  };
}
