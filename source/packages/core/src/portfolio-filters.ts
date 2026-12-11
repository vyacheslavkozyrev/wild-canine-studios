import { z } from "zod";
import type { DocumentTime } from "./content-documents.js";
import {
  documentTime,
  documentType,
  missingOr,
  text,
} from "./document-schema.js";
import type { LocalizedText } from "./entities.js";
import { err, ok, type Result } from "./result.js";
import { parseWith } from "./validate.js";

// The portfolio filter list of F-31 (architecture decision 30): one document
// holding the ordered filters of the portfolio page. An error names the field
// in its path and a code, never the value.

/** The id of the one filter list document. */
export const PORTFOLIO_FILTERS_ID = "portfolioFilters";

/** At least one filter, at most twelve (F-31 D3). */
export const MIN_PORTFOLIO_FILTERS = 1;
export const MAX_PORTFOLIO_FILTERS = 12;

/** A name has 1 to 40 characters after trimming (F-31 D3). */
export const MAX_FILTER_NAME_LENGTH = 40;

export interface PortfolioFilterItem {
  /** The `?filter=` link value; made once and never changed (F-31 D2). */
  readonly key: string;
  readonly name: LocalizedText;
}

export interface PortfolioFilterListDocument {
  readonly id: typeof PORTFOLIO_FILTERS_ID;
  readonly type: "portfolioFilters";
  /** In the order the page shows them. */
  readonly filters: readonly PortfolioFilterItem[];
  readonly updatedAt: DocumentTime;
}

const name = z
  .string("required")
  .trim()
  .min(1, "required")
  .max(MAX_FILTER_NAME_LENGTH, "too_long");

const filterSchema = z.object(
  { key: text, name: z.object({ en: name, es: name }, "required") },
  "required",
);

function checkUnique(
  filters: readonly PortfolioFilterItem[],
  ctx: z.RefinementCtx,
): void {
  const keys = new Set<string>();
  const names = { en: new Set<string>(), es: new Set<string>() };
  filters.forEach((filter, index) => {
    if (keys.has(filter.key)) {
      ctx.addIssue({
        code: "custom",
        message: "invalid_input",
        path: [index, "key"],
      });
    }
    keys.add(filter.key);
    for (const language of ["en", "es"] as const) {
      const folded = filter.name[language].toLowerCase();
      if (names[language].has(folded)) {
        ctx.addIssue({
          code: "custom",
          message: "duplicate_name",
          path: [index, "name", language],
        });
      }
      names[language].add(folded);
    }
  });
}

const filtersSchema = z
  .array(filterSchema, { error: missingOr("invalid_input") })
  .min(MIN_PORTFOLIO_FILTERS, "invalid_count")
  .max(MAX_PORTFOLIO_FILTERS, "invalid_count")
  .superRefine(checkUnique);

export const portfolioFilterListDocumentSchema = z.object(
  {
    id: z.literal(PORTFOLIO_FILTERS_ID, { error: missingOr("unknown_id") }),
    type: documentType("portfolioFilters"),
    filters: filtersSchema,
    updatedAt: documentTime,
  },
  "required",
);

export type FilterNameProblem = "required" | "too_long" | "duplicate_name";

/**
 * Every wrong name field of a filter being added or renamed at once, for a
 * form that shows all its messages together (F-31 AC-007, AC-008): empty,
 * over 40 characters, or the same as another filter's name in that language
 * (`others`, compared without case). The same rules as the saved list.
 */
export function filterNameProblems(
  input: LocalizedText,
  others: readonly LocalizedText[],
): Partial<Record<"en" | "es", FilterNameProblem>> {
  const found: Partial<Record<"en" | "es", FilterNameProblem>> = {};
  for (const language of ["en", "es"] as const) {
    const checked = parseWith(name, input[language]);
    if (!checked.ok) {
      found[language] =
        checked.error.code === "too_long" ? "too_long" : "required";
    } else if (
      others.some(
        (other) =>
          other[language].toLowerCase() === checked.value.toLowerCase(),
      )
    ) {
      found[language] = "duplicate_name";
    }
  }
  return found;
}

/** Checks a list of filters: the limits, the names and the unique keys. */
export function validatePortfolioFilters(
  input: unknown,
): Result<readonly PortfolioFilterItem[]> {
  return parseWith(filtersSchema, input);
}

export function validatePortfolioFilterListDocument(
  input: unknown,
): Result<PortfolioFilterListDocument> {
  return parseWith(portfolioFilterListDocumentSchema, input);
}

/**
 * The key for a new filter from its English name: lower case, accents removed,
 * letters and digits joined by single hyphens; `filter` when nothing is left;
 * `-2`, `-3`… added until it is not in `taken` (F-31 D2).
 */
export function generateFilterKey(
  englishName: string,
  taken: readonly string[],
): string {
  const base =
    englishName
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "filter";
  let key = base;
  for (let n = 2; taken.includes(key); n += 1) key = `${base}-${n}`;
  return key;
}

/**
 * An error of the list as an error of the one filter that was added or
 * renamed: a duplicate is reported on that filter's name, wherever the other
 * filter with the same name is.
 */
function forFilter<T>(
  result: Result<T>,
  index: number,
  fallback: readonly (string | number)[],
): Result<T> {
  if (result.ok) return result;
  const { code, path = [] } = result.error;
  if (code === "duplicate_name") return err(code, ["name", path[2] ?? "en"]);
  const [at, ...rest] = path;
  return at === index ? err(code, rest) : err(code, fallback);
}

/** Adds a filter at the end; its key comes from the English name. */
export function addFilter(
  list: readonly PortfolioFilterItem[],
  newName: unknown,
): Result<readonly PortfolioFilterItem[]> {
  const english =
    typeof newName === "object" && newName !== null && "en" in newName
      ? newName.en
      : undefined;
  const key = generateFilterKey(
    typeof english === "string" ? english : "",
    list.map((filter) => filter.key),
  );
  return forFilter(
    validatePortfolioFilters([...list, { key, name: newName }]),
    list.length,
    [],
  );
}

/** Renames a filter; its key and place stay. */
export function renameFilter(
  list: readonly PortfolioFilterItem[],
  key: string,
  newName: unknown,
): Result<readonly PortfolioFilterItem[]> {
  const index = list.findIndex((filter) => filter.key === key);
  if (index < 0) return err("not_found", ["key"]);
  return forFilter(
    validatePortfolioFilters(
      list.map((filter, at) =>
        at === index ? { key: filter.key, name: newName } : filter,
      ),
    ),
    index,
    [],
  );
}

/**
 * The filters in the order of `orderedKeys`, which must be exactly the stored
 * keys, each once; anything else is `invalid_order` with the path `["keys"]`.
 */
export function reorderFilters(
  list: readonly PortfolioFilterItem[],
  orderedKeys: unknown,
): Result<readonly PortfolioFilterItem[]> {
  if (
    !Array.isArray(orderedKeys) ||
    orderedKeys.length !== list.length ||
    !orderedKeys.every((key): key is string => typeof key === "string")
  ) {
    return err("invalid_order", ["keys"]);
  }
  const ordered: PortfolioFilterItem[] = [];
  for (const key of orderedKeys) {
    const found = list.find((filter) => filter.key === key);
    if (found === undefined || ordered.includes(found)) {
      return err("invalid_order", ["keys"]);
    }
    ordered.push(found);
  }
  return ok(ordered);
}

/**
 * Removes a filter. The last remaining filter is `last_filter`; a filter that
 * a photo has is `filter_in_use` (F-31 D4); an unknown key is `not_found`.
 */
export function removeFilter(
  list: readonly PortfolioFilterItem[],
  key: string,
  photos: readonly { readonly filters: readonly string[] }[],
): Result<readonly PortfolioFilterItem[]> {
  if (!list.some((filter) => filter.key === key)) {
    return err("not_found", ["key"]);
  }
  if (list.length <= MIN_PORTFOLIO_FILTERS) return err("last_filter", ["key"]);
  if (photos.some((photo) => photo.filters.includes(key))) {
    return err("filter_in_use", ["key"]);
  }
  return ok(list.filter((filter) => filter.key !== key));
}
