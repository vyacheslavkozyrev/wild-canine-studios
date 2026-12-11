import {
  addFilter,
  err,
  PORTFOLIO_FILTERS_ID,
  removeFilter,
  renameFilter,
  reorderFilters,
  validatePortfolioFilterListDocument,
  type DocumentTime,
  type PortfolioFilterItem,
  type PortfolioFilterListDocument,
} from "@wcs/core";
import type { Revalidate } from "./change.js";
import { PORTFOLIO_TAG } from "./tags.js";
import type {
  PolicyChangeResult,
  Repositories,
} from "../repositories/types.js";

// The change functions of the portfolio filter list (F-31 AC-005, AC-007 to
// AC-011): each applies the `core` rules to the stored list and writes it
// through the repository, so a refused change writes nothing and revalidates
// nothing. A success revalidates the portfolio tag, which the portfolio page,
// the admin photo forms and the home page read through.

export type PortfolioFilterChangeResult<T> = PolicyChangeResult<T>;

export type PortfolioFilterChanges = ReturnType<
  typeof createPortfolioFilterChanges
>;

export function createPortfolioFilterChanges(
  repositories: Repositories,
  revalidate: Revalidate,
) {
  const { portfolioFilters, portfolioPhotos } = repositories;

  /** The stored filters; a list that is not stored is `not_found`. */
  async function stored(): Promise<
    PortfolioFilterChangeResult<readonly PortfolioFilterItem[]>
  > {
    const found = await portfolioFilters.get();
    if (!found.ok) return found;
    return found.value === null
      ? err("not_found")
      : { ok: true, value: found.value.filters };
  }

  /** Reads the list, applies `change` to it and writes the result. */
  async function change(
    now: DocumentTime,
    apply: (
      list: readonly PortfolioFilterItem[],
    ) => Promise<PortfolioFilterChangeResult<readonly PortfolioFilterItem[]>>,
  ): Promise<PortfolioFilterChangeResult<PortfolioFilterListDocument>> {
    try {
      const current = await stored();
      if (!current.ok) return current;
      const changed = await apply(current.value);
      if (!changed.ok) return changed;
      const checked = validatePortfolioFilterListDocument({
        id: PORTFOLIO_FILTERS_ID,
        type: "portfolioFilters",
        filters: changed.value,
        updatedAt: now,
      });
      if (!checked.ok) return checked;
      const written = await portfolioFilters.put(checked.value);
      if (!written.ok) return written;
      await revalidate([PORTFOLIO_TAG]);
      return written;
    } catch {
      return {
        ok: false,
        error: { code: "unavailable", documentType: "portfolioFilters" },
      };
    }
  }

  return {
    /** Adds a filter at the end; its key comes from the English name. */
    addPortfolioFilter: (newName: unknown, now: DocumentTime) =>
      change(now, async (list) => addFilter(list, newName)),

    /** Renames a filter; its key, place and photos stay. */
    renamePortfolioFilter: (key: string, newName: unknown, now: DocumentTime) =>
      change(now, async (list) => renameFilter(list, key, newName)),

    /** Saves the order: `orderedKeys` must be exactly the stored keys. */
    reorderPortfolioFilters: (orderedKeys: unknown, now: DocumentTime) =>
      change(now, async (list) => reorderFilters(list, orderedKeys)),

    /** Removes an unused filter that is not the last one. */
    removePortfolioFilter: (key: string, now: DocumentTime) =>
      change(now, async (list) => {
        const photos = await portfolioPhotos.list();
        if (!photos.ok) return photos;
        return removeFilter(list, key, photos.value);
      }),
  };
}
