import {
  PRICING_SETTINGS_ID,
  STUDIO_SETTINGS_ID,
  checkCatalog,
  checkPortfolioOrder,
  err,
  reorderServices,
  serviceIdFromName,
  validatePageTextDocument,
  validatePortfolioPhotoDocument,
  validateDiscountRate,
  validatePricingSettingsDocument,
  validateService,
  validateServiceDocument,
  validateStudioSettingsDocument,
  type DocumentTime,
  type Id,
  type LocalizedText,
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
} from "../repositories/types.js";
import { checkStoredPhotoFilters } from "./portfolio-changes.js";
import {
  CATALOG_TAG,
  PORTFOLIO_TAG,
  STUDIO_TAG,
  pageTag,
  policyTag,
} from "./tags.js";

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

/** A new service as the owner adds it: its id and sort order are made for it. */
export type NewServiceInput = Omit<
  ChangeInput<ServiceDocument>,
  "id" | "sortOrder"
>;

/** The three pricing settings of the Prices and delivery form (F-11 AC-018). */
export type PricesAndDeliveryInput = Pick<
  PricingSettingsDocument,
  "depositCents" | "extraPhotoCents" | "deliveryDays"
>;

/** What a stored photo's save cannot change (F-10 AC-031). */
const FIXED_PHOTO_FIELDS = [
  "imageVersion",
  "width",
  "height",
  "sourceBookingId",
  "order",
] as const;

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

  /** The stored pricing settings; missing ones are `not_found` (F-11 AC-011). */
  async function storedSettings(): Promise<
    ChangeResult<PricingSettingsDocument>
  > {
    const settings = await repositories.pricingSettings.get();
    if (!settings.ok) return settings;
    return settings.value === null
      ? err("not_found")
      : { ok: true, value: settings.value };
  }

  /** Validates the settings, checks them against the stored services, writes. */
  async function putPricingSettings(
    input: SingletonInput<PricingSettingsDocument>,
    now: DocumentTime,
  ): Promise<ChangeResult<PricingSettingsDocument>> {
    const checked = validatePricingSettingsDocument({
      ...input,
      id: PRICING_SETTINGS_ID,
      type: "pricingSettings",
      updatedAt: now,
    });
    if (!checked.ok) return checked;
    const services = await repositories.services.list();
    if (!services.ok) return services;
    const catalog = checkCatalog(services.value, checked.value);
    if (!catalog.ok && catalog.error.code !== "last_active_service") {
      return catalog;
    }
    return repositories.pricingSettings.put(checked.value);
  }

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
    /**
     * Saves a service (F-11 AC-008, AC-022): checks its price against the
     * current pricing settings (F-04), refuses a change of a stored service's
     * availability (`availability_fixed`, D2) and runs the catalog check with
     * the change applied (D4, D5). Missing pricing settings are `not_found`
     * (F-11 AC-011). An id not stored yet creates the service, as the seed does.
     */
    saveService: (input: ChangeInput<ServiceDocument>, now: DocumentTime) =>
      change<ServiceDocument>("service", [CATALOG_TAG], async () => {
        const checked = validateServiceDocument({
          ...input,
          type: "service",
          updatedAt: now,
        });
        if (!checked.ok) return checked;
        const settings = await storedSettings();
        if (!settings.ok) return settings;
        const priced = validateService(input, settings.value);
        if (!priced.ok) return priced;
        const stored = await repositories.services.list();
        if (!stored.ok) return stored;
        const previous = stored.value.find(({ id }) => id === input.id);
        if (
          previous !== undefined &&
          previous.availability !== checked.value.availability
        ) {
          return err("availability_fixed", ["availability"]);
        }
        const catalog = checkCatalog(
          previous === undefined
            ? [...stored.value, checked.value]
            : stored.value.map((service) =>
                service.id === input.id ? checked.value : service,
              ),
          settings.value,
        );
        return catalog.ok ? repositories.services.put(checked.value) : catalog;
      }),
    /**
     * Adds a service (F-11 AC-013, AC-022): its id is made once from its
     * English name (D2) and it goes last in the order. An id written by
     * another change meanwhile is refused (`service_id_taken`).
     */
    addService: (input: NewServiceInput, now: DocumentTime) =>
      change<ServiceDocument>("service", [CATALOG_TAG], async () => {
        const stored = await repositories.services.list();
        if (!stored.ok) return stored;
        // An untyped caller may send no name; the schema then refuses it.
        const name: unknown = (input.name as Partial<LocalizedText> | undefined)
          ?.en;
        const id = serviceIdFromName(
          typeof name === "string" ? name : "",
          stored.value.map((service) => service.id),
        );
        const sortOrder =
          Math.max(0, ...stored.value.map((service) => service.sortOrder)) + 1;
        const checked = validateServiceDocument({
          ...input,
          id,
          sortOrder,
          type: "service",
          updatedAt: now,
        });
        if (!checked.ok) return checked;
        const settings = await storedSettings();
        if (!settings.ok) return settings;
        const priced = validateService(checked.value, settings.value);
        if (!priced.ok) return priced;
        const catalog = checkCatalog(
          [...stored.value, checked.value],
          settings.value,
        );
        if (!catalog.ok) return catalog;
        const taken = await repositories.services.get(id);
        if (!taken.ok) return taken;
        if (taken.value !== null) return err("service_id_taken", ["id"]);
        return repositories.services.put(checked.value);
      }),
    /**
     * Saves the order of the services (F-11 AC-015, AC-016, D6): `ids` must be
     * exactly the stored ids, each once (`invalid_order`); the sort orders
     * become 1, 2, 3… and the services whose sort order changed are written
     * together, all or none. Answers the services in their new order.
     */
    saveServiceOrder: (ids: readonly Id[], now: DocumentTime) =>
      change<readonly ServiceDocument[]>("service", [CATALOG_TAG], async () => {
        const stored = await repositories.services.list();
        if (!stored.ok) return stored;
        const orders = reorderServices(
          stored.value.map((service) => service.id),
          ids,
        );
        if (!orders.ok) return orders;
        const byId = new Map(
          stored.value.map((service) => [service.id, service]),
        );
        const ordered: ServiceDocument[] = [];
        const changed: ServiceDocument[] = [];
        for (const { id, sortOrder } of orders.value) {
          const service = byId.get(id);
          // `reorderServices` accepted only the stored ids.
          if (service === undefined) return err("invalid_order", ["ids"]);
          if (service.sortOrder === sortOrder) {
            ordered.push(service);
            continue;
          }
          const moved = { ...service, sortOrder, updatedAt: now };
          ordered.push(moved);
          changed.push(moved);
        }
        const written = await repositories.services.replaceAll(changed);
        return written.ok ? { ok: true, value: ordered } : written;
      }),
    /**
     * Saves the pricing settings (F-07, F-11 AC-022): refused when a stored
     * service's price after the referral discount would be below the deposit
     * (D4). A prices change never changes which services are active, so the
     * last active service rule does not apply to it (the seed saves the
     * settings before any service).
     */
    savePricingSettings: (
      input: SingletonInput<PricingSettingsDocument>,
      now: DocumentTime,
    ) =>
      change("pricingSettings", [CATALOG_TAG], () =>
        putPricingSettings(input, now),
      ),
    /**
     * Saves the deposit, the extra photo price and the delivery time (F-11
     * AC-018), every other setting as stored; refused as `savePricingSettings`.
     */
    savePricesAndDelivery: (
      { depositCents, extraPhotoCents, deliveryDays }: PricesAndDeliveryInput,
      now: DocumentTime,
    ) =>
      change("pricingSettings", [CATALOG_TAG], async () => {
        const settings = await storedSettings();
        if (!settings.ok) return settings;
        // `putPricingSettings` sets the id, type and updatedAt again.
        return putPricingSettings(
          { ...settings.value, depositCents, extraPhotoCents, deliveryDays },
          now,
        );
      }),
    /**
     * Saves the referral discount rate (F-13 AC-005), every other pricing
     * setting as stored: a whole percent from 0 to 50 (`invalid_percent`),
     * and no service, active or not, may fall below the deposit after it
     * (`price_below_deposit`). Revalidates the catalog tag, which the services
     * and FAQ pages are cached with, as `savePricesAndDelivery` does.
     */
    saveDiscountRate: (percent: unknown, now: DocumentTime) =>
      change("pricingSettings", [CATALOG_TAG], async () => {
        const settings = await storedSettings();
        if (!settings.ok) return settings;
        const services = await repositories.services.list();
        if (!services.ok) return services;
        const checked = validateDiscountRate(
          percent,
          services.value,
          settings.value,
        );
        if (!checked.ok) return checked;
        // `putPricingSettings` sets the id, type and updatedAt again.
        return putPricingSettings(
          { ...settings.value, referralDiscountPercent: checked.value },
          now,
        );
      }),
    /**
     * Saves a photo's texts, filters and flags (F-10 AC-031). A stored photo's
     * image version, size, source and order are fixed (`field_fixed`): the
     * image changes only by a new upload, the order by `savePortfolioOrder`.
     * An id not stored yet creates the photo, as the seed does.
     */
    savePortfolioPhoto: (
      input: ChangeInput<PortfolioPhotoDocument>,
      now: DocumentTime,
    ) =>
      change<PortfolioPhotoDocument>(
        "portfolioPhoto",
        [PORTFOLIO_TAG],
        async () => {
          const checked = validatePortfolioPhotoDocument({
            ...input,
            type: "portfolioPhoto",
            updatedAt: now,
          });
          if (!checked.ok) return checked;
          const listed = await checkStoredPhotoFilters(
            repositories,
            checked.value.filters,
          );
          if (!listed.ok) return listed;
          const previous = await repositories.portfolioPhotos.get(input.id);
          if (!previous.ok) return previous;
          const fixed =
            previous.value &&
            FIXED_PHOTO_FIELDS.find(
              (field) => previous.value?.[field] !== checked.value[field],
            );
          if (fixed) return err("field_fixed", [fixed]);
          return repositories.portfolioPhotos.put(checked.value);
        },
      ),
    /**
     * Saves the order of the photos (F-10 AC-019, AC-031): `ids` must be
     * exactly the stored ids, each once (`invalid_order`); the orders become
     * 1, 2, 3… and the photos whose order changed are written. When a write
     * fails the ones already written are put back. Answers the photos in
     * their new order.
     */
    savePortfolioOrder: (ids: readonly Id[], now: DocumentTime) =>
      change<readonly PortfolioPhotoDocument[]>(
        "portfolioPhoto",
        [PORTFOLIO_TAG],
        async () => {
          const stored = await repositories.portfolioPhotos.list();
          if (!stored.ok) return stored;
          const orders = checkPortfolioOrder(
            ids,
            stored.value.map((photo) => photo.id),
          );
          if (!orders.ok) return orders;
          const byId = new Map(stored.value.map((photo) => [photo.id, photo]));
          const ordered: PortfolioPhotoDocument[] = [];
          const written: PortfolioPhotoDocument[] = [];
          // Best effort: a put that fails does not stop the others.
          const putBack = async () => {
            for (const moved of written) {
              const before = byId.get(moved.id);
              if (!before) continue;
              try {
                await repositories.portfolioPhotos.put(before);
              } catch {
                // The save already reports its own failure.
              }
            }
          };
          for (const { id, order } of orders.value) {
            const photo = byId.get(id);
            // `checkPortfolioOrder` accepted only the stored ids.
            if (photo === undefined) return err("invalid_order", ["ids"]);
            if (photo.order === order) {
              ordered.push(photo);
              continue;
            }
            const moved = { ...photo, order, updatedAt: now };
            let result: ChangeResult<PortfolioPhotoDocument>;
            try {
              result = await repositories.portfolioPhotos.put(moved);
            } catch (thrown) {
              await putBack();
              throw thrown;
            }
            if (!result.ok) {
              await putBack();
              return result;
            }
            ordered.push(moved);
            written.push(moved);
          }
          return { ok: true, value: ordered };
        },
      ),
  };
}
