import {
  checkPhotoFilters,
  err,
  placeNewPhoto,
  validatePortfolioPhotoDocument,
  type DocumentTime,
  type Id,
  type LocalizedText,
  type PortfolioPhotoDocument,
  type PortfolioPhotoFilter,
} from "@wcs/core";
import type { Revalidate } from "./change.js";
import { PORTFOLIO_TAG } from "./tags.js";
import type {
  PolicyChangeResult,
  Repositories,
  RepositoryResult,
} from "../repositories/types.js";
import type { PortfolioImageStore } from "../portfolio/image-store.js";
import { processPhoto } from "../portfolio/process-photo.js";

// Adding and deleting a photo (F-10 AC-024, AC-029, AC-030, AC-031): the record
// and its two stored files change together. The record is saved last when
// adding and removed first when deleting, so a record never points at files
// that are not there.

export type PortfolioChangeResult<T> = PolicyChangeResult<T>;

/** The texts and flags of a new photo, as the owner fills the form. */
export interface NewPhotoFields {
  readonly description: LocalizedText;
  readonly caption: LocalizedText;
  readonly filters: readonly PortfolioPhotoFilter[];
  readonly published: boolean;
  readonly bestPhoto: boolean;
}

/** The caller makes the ids: `core` has no randomness. */
export interface NewPhotoIds {
  readonly id: Id;
  readonly imageVersion: string;
}

/** What is logged when files stay behind: a code and the photo id only. */
export interface PortfolioLogEntry {
  readonly code: string;
  readonly id: Id;
}

const unavailable = {
  ok: false,
  error: { code: "unavailable", documentType: "portfolioPhoto" },
} as const;

/**
 * A photo's filters against the list stored now (F-31 AC-012, AC-014): read at
 * each save, so a filter removed in another tab is refused and one added a
 * moment ago is accepted. A list that is not stored is `not_found`.
 */
export async function checkStoredPhotoFilters(
  repositories: Repositories,
  filters: unknown,
): Promise<PolicyChangeResult<null>> {
  const list = await repositories.portfolioFilters.get();
  if (!list.ok) return list;
  if (list.value === null) return err("not_found");
  const checked = checkPhotoFilters(filters, list.value.filters);
  return checked.ok ? { ok: true, value: null } : checked;
}

export type PortfolioChanges = ReturnType<typeof createPortfolioChanges>;

export function createPortfolioChanges(
  repositories: Repositories,
  store: PortfolioImageStore,
  revalidate: Revalidate,
  log: (entry: PortfolioLogEntry) => void = (entry) => {
    console.error("portfolio", entry.code, entry.id);
  },
) {
  const { portfolioPhotos } = repositories;

  /** Removes stored files that no record points at; a failure is only logged. */
  async function dropFiles(key: { id: Id; version: string }): Promise<boolean> {
    try {
      const removed = await store.delete(key);
      return removed.ok;
    } catch {
      return false;
    }
  }

  async function add(
    upload: Uint8Array,
    fields: NewPhotoFields,
    ids: NewPhotoIds,
    now: DocumentTime,
  ): Promise<PortfolioChangeResult<PortfolioPhotoDocument>> {
    const processed = await processPhoto(upload);
    if (!processed.ok) return processed;
    const { web, thumb } = processed.value;

    const stored = await portfolioPhotos.list();
    if (!stored.ok) return stored;
    const { id, order } = placeNewPhoto(stored.value, ids.id);
    const checked = validatePortfolioPhotoDocument({
      ...fields,
      id,
      type: "portfolioPhoto",
      imageVersion: ids.imageVersion,
      width: web.width,
      height: web.height,
      order,
      updatedAt: now,
    });
    if (!checked.ok) return checked;
    const listed = await checkStoredPhotoFilters(repositories, fields.filters);
    if (!listed.ok) return listed;

    const key = { id, version: ids.imageVersion };
    const saved = await store.save(key, {
      web: web.bytes,
      thumb: thumb.bytes,
    });
    if (!saved.ok) {
      // A partly written store is cleaned; no record exists yet.
      if (!(await dropFiles(key))) log({ code: "files_not_deleted", id });
      return unavailable;
    }
    let written: RepositoryResult<PortfolioPhotoDocument>;
    try {
      written = await portfolioPhotos.put(checked.value);
    } catch {
      written = unavailable;
    }
    if (!written.ok) {
      if (!(await dropFiles(key))) log({ code: "files_not_deleted", id });
      return written;
    }
    await revalidate([PORTFOLIO_TAG]);
    return written;
  }

  async function remove(id: Id): Promise<PortfolioChangeResult<null>> {
    const found = await portfolioPhotos.get(id);
    if (!found.ok) return found;
    const photo = found.value;
    if (photo === null) return err("not_found");

    const deleted = await portfolioPhotos.delete(id);
    if (!deleted.ok) return deleted;

    // The files go after the record: a failure leaves unreachable files, never
    // a record without them.
    if (!(await dropFiles({ id, version: photo.imageVersion }))) {
      log({ code: "files_not_deleted", id });
    }

    // The record is gone, so the pages are revalidated whatever happens next.
    let closed: RepositoryResult<null>;
    try {
      closed = await closeUpOrder();
    } catch {
      closed = unavailable;
    }
    await revalidate([PORTFOLIO_TAG]);
    return closed.ok ? { ok: true, value: null } : closed;
  }

  /** Renumbers the stored photos 1, 2, 3… in their order. */
  async function closeUpOrder(): Promise<RepositoryResult<null>> {
    const rest = await portfolioPhotos.list();
    if (!rest.ok) return rest;
    for (const [index, other] of rest.value.entries()) {
      if (other.order === index + 1) continue;
      const moved = await portfolioPhotos.put({ ...other, order: index + 1 });
      if (!moved.ok) return moved;
    }
    return { ok: true, value: null };
  }

  /** Runs a change, reporting a throw as `unavailable`. */
  async function guarded<T>(
    run: () => Promise<PortfolioChangeResult<T>>,
  ): Promise<PortfolioChangeResult<T>> {
    try {
      return await run();
    } catch {
      return unavailable;
    }
  }

  return {
    /**
     * Adds a photo (F-10 AC-024, AC-031): processes it, stores the two files,
     * then saves the record last, in the last place. When the record can't be
     * saved the files are removed; when the store can't be written no record
     * is made. The photo's id and image version come from the caller.
     */
    addPortfolioPhoto: (
      upload: Uint8Array,
      fields: NewPhotoFields,
      ids: NewPhotoIds,
      now: DocumentTime,
    ) => guarded(() => add(upload, fields, ids, now)),
    /**
     * Deletes a photo (F-10 AC-029, AC-030, AC-031): the record first, then
     * the two files, then the order closes up. When only the files fail it
     * still succeeds and logs the code and the photo id.
     */
    deletePortfolioPhoto: (id: Id) => guarded(() => remove(id)),
  };
}
