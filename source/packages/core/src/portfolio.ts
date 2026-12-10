import {
  PORTFOLIO_FILTERS,
  type PortfolioPhotoDocument,
  type PortfolioPhotoFilter,
} from "./catalog-documents";
import type { Id } from "./entities";
import type { PortfolioFilterItem } from "./portfolio-filters";
import { err, ok, type Result } from "./result";

/** The portfolio page shows every photo for this value (F-10 D5). */
export type PortfolioFilterChoice = PortfolioPhotoFilter | "all";

export type UploadType = "image/jpeg" | "image/png" | "image/webp";

/** At most 15 MB (F-10 AC-002). */
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

/** The long edge must be at least this many pixels (F-10 AC-002). */
export const MIN_UPLOAD_LONG_EDGE = 1000;

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  return signature.every((value, index) => bytes[index] === value);
}

/** The image type from the first bytes of the file, never from its name. */
export function detectImageType(bytes: Uint8Array): UploadType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "image/png";
  }
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export interface UploadCandidate {
  /** The type found by `detectImageType`; `null` when none. */
  readonly type: UploadType | null;
  readonly bytes: number;
  /** The longer side in pixels. */
  readonly longEdge: number;
}

/** Type, then size, then dimensions; the first rule broken is the error. */
export function checkUpload(upload: UploadCandidate): Result<UploadType> {
  if (upload.type === null) return err("unsupported_type");
  if (upload.bytes > MAX_UPLOAD_BYTES) return err("too_large");
  if (upload.longEdge < MIN_UPLOAD_LONG_EDGE) return err("too_small");
  return ok(upload.type);
}

/** An unknown or missing value is `all`. */
export function parseFilter(value: unknown): PortfolioFilterChoice {
  return PORTFOLIO_FILTERS.find((filter) => filter === value) ?? "all";
}

/** A key of the list, or `all` for an unknown or missing value (F-31). */
export function parseFilterChoice(
  value: unknown,
  list: readonly PortfolioFilterItem[],
): PortfolioFilterChoice {
  return list.find((item) => item.key === value)?.key ?? "all";
}

/**
 * A photo's filters against the current list: at least one (`required`),
 * no repeats (`invalid_input`), every key in the list (`filters_unknown`).
 * The error path is `["filters"]`; it never holds a value.
 */
export function checkPhotoFilters(
  filters: unknown,
  list: readonly PortfolioFilterItem[],
): Result<readonly string[]> {
  if (!Array.isArray(filters) || filters.length === 0) {
    return err("required", ["filters"]);
  }
  if (!filters.every((key): key is string => typeof key === "string")) {
    return err("invalid_input", ["filters"]);
  }
  if (new Set(filters).size !== filters.length) {
    return err("invalid_input", ["filters"]);
  }
  const known = new Set(list.map((item) => item.key));
  if (!filters.every((key) => known.has(key))) {
    return err("filters_unknown", ["filters"]);
  }
  return ok(filters);
}

function byOrder(
  photos: readonly PortfolioPhotoDocument[],
): PortfolioPhotoDocument[] {
  return [...photos].sort((a, b) => a.order - b.order);
}

/** Published photos in order, optionally those of one filter. */
export function publishedPhotos(
  photos: readonly PortfolioPhotoDocument[],
  filter: PortfolioFilterChoice = "all",
): PortfolioPhotoDocument[] {
  return byOrder(photos).filter(
    (photo) =>
      photo.published && (filter === "all" || photo.filters.includes(filter)),
  );
}

/** Published photos marked as best, in order (home page). */
export function bestPhotos(
  photos: readonly PortfolioPhotoDocument[],
): PortfolioPhotoDocument[] {
  return publishedPhotos(photos).filter((photo) => photo.bestPhoto);
}

export interface PortfolioPhotoOrder {
  readonly id: Id;
  readonly order: number;
}

/**
 * The orders 1, 2, 3… of the photos in the order given. `orderedIds` must be
 * exactly the stored ids, each once; anything else is `invalid_order` with
 * the path `["ids"]`.
 */
export function checkPortfolioOrder(
  orderedIds: unknown,
  storedIds: readonly Id[],
): Result<readonly PortfolioPhotoOrder[]> {
  if (
    !Array.isArray(orderedIds) ||
    orderedIds.length !== storedIds.length ||
    !orderedIds.every((id): id is Id => typeof id === "string")
  ) {
    return err("invalid_order", ["ids"]);
  }
  const given = new Set(orderedIds);
  if (
    given.size !== orderedIds.length ||
    !storedIds.every((id) => given.has(id))
  ) {
    return err("invalid_order", ["ids"]);
  }
  return ok(orderedIds.map((id, index) => ({ id, order: index + 1 })));
}

export interface NewPhotoPlacement {
  readonly id: Id;
  /** Last position: one after the highest stored order. */
  readonly order: number;
}

/** The id (supplied by the caller, `core` has no randomness) and the last position. */
export function placeNewPhoto(
  photos: readonly PortfolioPhotoDocument[],
  id: Id,
): NewPhotoPlacement {
  return { id, order: Math.max(0, ...photos.map((photo) => photo.order)) + 1 };
}
