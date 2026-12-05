import {
  currentPolicyVersion,
  type PageTextDocument,
  type PageTextId,
  type PolicyId,
  type PolicyVersionDocument,
  type PortfolioPhotoDocument,
  type PricingSettingsDocument,
  type ServiceDocument,
  type StudioSettingsDocument,
} from "@wcs/core";
import type {
  DocumentType,
  Found,
  Repositories,
  RepositoryError,
  RepositoryResult,
} from "../repositories/types";

// The read functions of the public content (F-07 AC-011, AC-017; architecture
// decision 30): the only readers of the repositories besides the change
// functions and the seed script. Each returns the data or a typed error, and
// never throws: a repository that throws is reported as `unavailable`.

/** Why a read failed: a repository error, or a document that is not there. */
export type ReadError =
  | RepositoryError
  | { readonly code: "not_found"; readonly documentType: DocumentType };

export type ReadResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: ReadError };

export interface ContentReader {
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
  /**
   * The version a signature records (F-15): the current published version of
   * the policy, one for both languages.
   */
  policyVersionForSignature(id: PolicyId): Promise<ReadResult<string>>;
}

const fail = (
  code: ReadError["code"],
  documentType: DocumentType,
): ReadResult<never> => ({ ok: false, error: { code, documentType } });

/** Runs a repository call, reporting a throw as `unavailable`. */
async function guarded<T>(
  documentType: DocumentType,
  read: () => Promise<RepositoryResult<T>>,
): Promise<ReadResult<T>> {
  try {
    return await read();
  } catch {
    return fail("unavailable", documentType);
  }
}

/** A missing document becomes `not_found`. */
async function required<T>(
  documentType: DocumentType,
  read: () => Promise<Found<T>>,
): Promise<ReadResult<T>> {
  const result = await guarded(documentType, read);
  if (!result.ok) return result;
  if (result.value === null) return fail("not_found", documentType);
  return { ok: true, value: result.value };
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
    policyVersionForSignature: async (id) => {
      const result = await currentPolicy(id);
      return result.ok ? { ok: true, value: result.value.version } : result;
    },
  };
}
