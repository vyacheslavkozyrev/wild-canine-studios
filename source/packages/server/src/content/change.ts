import {
  PRICING_SETTINGS_ID,
  STUDIO_SETTINGS_ID,
  validatePageTextDocument,
  validatePortfolioPhotoDocument,
  validatePricingSettingsDocument,
  validateService,
  validateServiceDocument,
  validateStudioSettingsDocument,
  type DocumentTime,
  type PageTextDocument,
  type PolicyDraftInput,
  type PolicyId,
  type PortfolioPhotoDocument,
  type PricingSettingsDocument,
  type Result,
  type ServiceDocument,
  type StudioSettingsDocument,
} from "@wcs/core";
import type {
  DocumentType,
  PolicyChangeResult,
  Repositories,
  RepositoryResult,
} from "../repositories/types";
import {
  CATALOG_TAG,
  PORTFOLIO_TAG,
  STUDIO_TAG,
  pageTag,
  policyTag,
} from "./tags";

// The change functions of the content (F-07 AC-012, AC-013; architecture
// decision 30): with the read functions and the seed script, the only callers
// of the repositories. Each validates its input with `core` before writing,
// so a refused change writes nothing, and after a successful write revalidates
// the cache tags of the public content it changed, and only those.

/** Why a change failed: a repository error or the `core` rule that refused it. */
export type ChangeResult<T> = PolicyChangeResult<T>;

/**
 * Revalidates the cached pages tagged with `tags`; `web` gives it. A throw
 * reaches the caller of the change, whose write has already happened.
 */
export type Revalidate = (tags: readonly string[]) => void | Promise<void>;

/** A document as the owner edits it: no `type` and no `updatedAt`. */
export type ChangeInput<Doc> = Omit<Doc, "type" | "updatedAt">;

/** The one document of its type: its id is fixed, too. */
export type SingletonInput<Doc> = Omit<Doc, "id" | "type" | "updatedAt">;

export type ContentChanges = ReturnType<typeof createContentChanges>;

/** Writes the document only when `core` accepted it. */
const put = async <Doc>(
  checked: Result<Doc>,
  repository: { put(document: Doc): Promise<RepositoryResult<Doc>> },
): Promise<ChangeResult<Doc>> =>
  checked.ok ? repository.put(checked.value) : checked;

export function createContentChanges(
  repositories: Repositories,
  revalidate: Revalidate,
) {
  /**
   * Runs a change, reporting a throw as `unavailable`, and revalidates the tags
   * only when it succeeded.
   */
  async function change<T>(
    documentType: DocumentType,
    tags: readonly string[],
    run: () => Promise<ChangeResult<T>>,
  ): Promise<ChangeResult<T>> {
    let result: ChangeResult<T>;
    try {
      result = await run();
    } catch {
      return { ok: false, error: { code: "unavailable", documentType } };
    }
    if (result.ok && tags.length > 0) await revalidate(tags);
    return result;
  }

  const { policyVersions } = repositories;

  return {
    saveStudioSettings: (
      input: SingletonInput<StudioSettingsDocument>,
      now: DocumentTime,
    ) =>
      change("studioSettings", [STUDIO_TAG], () =>
        put(
          validateStudioSettingsDocument({
            ...input,
            id: STUDIO_SETTINGS_ID,
            type: "studioSettings",
            updatedAt: now,
          }),
          repositories.studioSettings,
        ),
      ),
    savePageText: (input: ChangeInput<PageTextDocument>, now: DocumentTime) =>
      change("pageText", [pageTag(input.id)], () =>
        put(
          validatePageTextDocument({
            ...input,
            type: "pageText",
            updatedAt: now,
          }),
          repositories.pageTexts,
        ),
      ),
    /** A draft is not public, so it revalidates nothing. */
    createPolicyDraft: (input: PolicyDraftInput, now: DocumentTime) =>
      change("policyVersion", [], () => policyVersions.createDraft(input, now)),
    editPolicyDraft: (input: PolicyDraftInput, now: DocumentTime) =>
      change("policyVersion", [], () =>
        policyVersions.replaceDraft(input, now),
      ),
    /**
     * Publishes a draft with the owner's choice of legal review (F-08 AC-037,
     * AC-041); `core` refuses a value outside `pending` and `reviewed`.
     */
    publishPolicy: (
      policyId: PolicyId,
      version: string,
      legalReview: unknown,
      now: DocumentTime,
    ) =>
      change("policyVersion", [policyTag(policyId)], () =>
        policyVersions.publish(policyId, version, legalReview, now),
      ),
    /**
     * Deletes a draft (F-08 AC-036, AC-041); anything but a draft is refused
     * with `not_a_draft`. A draft is not public, so it revalidates nothing.
     */
    discardPolicyDraft: (policyId: PolicyId, version: string) =>
      change("policyVersion", [], () =>
        policyVersions.deleteDraft(policyId, version),
      ),
    /** Also checks the price against the current pricing settings (F-04). */
    saveService: (input: ChangeInput<ServiceDocument>, now: DocumentTime) =>
      change<ServiceDocument>("service", [CATALOG_TAG], async () => {
        const checked = validateServiceDocument({
          ...input,
          type: "service",
          updatedAt: now,
        });
        if (!checked.ok) return checked;
        const settings = await repositories.pricingSettings.get();
        if (!settings.ok) return settings;
        if (settings.value === null) {
          return { ok: false, error: { code: "not_found" } };
        }
        const priced = validateService(input, settings.value);
        return priced.ok ? repositories.services.put(checked.value) : priced;
      }),
    savePricingSettings: (
      input: SingletonInput<PricingSettingsDocument>,
      now: DocumentTime,
    ) =>
      change("pricingSettings", [CATALOG_TAG], () =>
        put(
          validatePricingSettingsDocument({
            ...input,
            id: PRICING_SETTINGS_ID,
            type: "pricingSettings",
            updatedAt: now,
          }),
          repositories.pricingSettings,
        ),
      ),
    savePortfolioPhoto: (
      input: ChangeInput<PortfolioPhotoDocument>,
      now: DocumentTime,
    ) =>
      change("portfolioPhoto", [PORTFOLIO_TAG], () =>
        put(
          validatePortfolioPhotoDocument({
            ...input,
            type: "portfolioPhoto",
            updatedAt: now,
          }),
          repositories.portfolioPhotos,
        ),
      ),
  };
}
