import { Zip, ZipPassThrough } from "fflate";
import {
  deliveredPhotoIds,
  markZipFailed,
  markZipReady,
  originalBlobName,
  zipEntryNames,
  zipNeedsBuilding,
  orderZipState,
  type OrderDocument,
  type PhotoDocument,
  type ZipFailureReason,
} from "@wcs/core";
import { allPhotos } from "../photos/all-photos.js";
import type { Repositories } from "../repositories/types.js";
import { zipBlobName, type DeliveryStore } from "./store.js";

// The zip job (F-20 AC-014 to AC-018, AC-035, decision 47 D4, D5). It reads the
// order's delivered photos only, streams each original into a store-only zip
// (no recompression, one piece in memory at a time), and the store gives the
// zip its final name only when complete. A zip already `ready` is left alone.
// A failure throws `BuildZipError` so the queue retries; on the last try the
// order is marked `failed` with a code first. Logs and errors hold the booking
// id, a state and a code only: never a file name, an address or a link.

export class BuildZipError extends Error {
  readonly code: ZipFailureReason;
  constructor(code: ZipFailureReason) {
    super(`delivery zip failed: ${code}`);
    this.name = "BuildZipError";
    this.code = code;
  }
}

export interface BuildZipLog {
  readonly bookingId: string;
  readonly state: string;
  readonly code: string;
}

export interface BuildZipDeps {
  readonly repositories: Repositories;
  readonly store: Pick<DeliveryStore, "openOriginalStream" | "writeZip">;
  readonly now: () => Date;
  readonly log: (entry: BuildZipLog) => void;
}

export type BuildZipResult = "ready" | "skipped";

/** The delivered photos in the order the client chose them; a photo that is not `ready` is left out (AC-015). */
function deliveredPhotos(
  order: OrderDocument,
  photos: readonly PhotoDocument[],
): PhotoDocument[] {
  const byId = new Map(photos.map((photo) => [photo.id, photo]));
  const chosen: PhotoDocument[] = [];
  for (const id of deliveredPhotoIds(order)) {
    const photo = byId.get(id);
    if (photo?.state === "ready") chosen.push(photo);
  }
  return chosen;
}

/**
 * The zip as a stream of pieces. Each original is read piece by piece and
 * pushed into the zip; the pieces the zip produces are handed on at once.
 * `fail` is called with the code before the stream throws.
 */
async function* zipPieces(
  bookingId: string,
  photos: readonly PhotoDocument[],
  store: BuildZipDeps["store"],
  fail: (code: ZipFailureReason) => void,
): AsyncGenerator<Uint8Array> {
  const names = zipEntryNames(photos);
  const out: Uint8Array[] = [];
  let zipError: unknown = null;
  const zip = new Zip((error, chunk) => {
    if (error) zipError = error;
    else out.push(chunk);
  });
  const drain = function* (): Generator<Uint8Array> {
    if (zipError !== null) {
      fail("unexpected");
      throw new BuildZipError("unexpected");
    }
    while (out.length > 0) {
      const piece = out.shift();
      if (piece !== undefined && piece.byteLength > 0) yield piece;
    }
  };

  for (const [index, photo] of photos.entries()) {
    const opened = await store.openOriginalStream(
      originalBlobName(bookingId, photo.id),
    );
    if (!opened.ok) {
      const code =
        opened.error === "not_found" ? "original_missing" : "storage_error";
      fail(code);
      throw new BuildZipError(code);
    }
    // A name from `zipEntryNames` is set for every photo.
    const entry = new ZipPassThrough(names[index] ?? "photo");
    zip.add(entry);
    try {
      for await (const chunk of opened.value) {
        entry.push(chunk, false);
        yield* drain();
      }
    } catch (error) {
      if (error instanceof BuildZipError) throw error;
      fail("storage_error");
      throw new BuildZipError("storage_error");
    }
    entry.push(new Uint8Array(0), true);
    yield* drain();
  }
  zip.end();
  yield* drain();
}

async function saveOrder(
  bookingId: string,
  deps: BuildZipDeps,
  change: (order: OrderDocument, at: string) => OrderDocument | null,
): Promise<"saved" | "unchanged"> {
  // One reload on a conflict: another run may have finished the order.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const found = await deps.repositories.orders.getByBooking(bookingId);
    if (!found.ok) throw new BuildZipError("storage_error");
    const order = found.value;
    if (order === null) return "unchanged";
    const changed = change(order, deps.now().toISOString());
    if (changed === null) return "unchanged";
    const written = await deps.repositories.orders.put(
      { ...changed, version: order.version + 1 },
      order.version,
    );
    if (written.ok) return "saved";
    if (written.error.code !== "conflict")
      throw new BuildZipError("storage_error");
  }
  throw new BuildZipError("storage_error");
}

export async function buildDeliveryZip(
  bookingId: string,
  deps: BuildZipDeps,
  options: { readonly lastTry: boolean },
): Promise<BuildZipResult> {
  const note = (state: string, code: string) =>
    deps.log({ bookingId, state, code });

  const found = await deps.repositories.orders.getByBooking(bookingId);
  if (!found.ok) {
    note("unknown", "storage_error");
    throw new BuildZipError("storage_error");
  }
  const order = found.value;
  if (
    order === null ||
    order.status !== "paid" ||
    !zipNeedsBuilding(orderZipState(order))
  ) {
    note(order === null ? "none" : orderZipState(order), "skipped");
    return "skipped";
  }

  let code: ZipFailureReason = "unexpected";
  const failWith = async (reason: ZipFailureReason): Promise<never> => {
    note("preparing", reason);
    if (options.lastTry) {
      try {
        await saveOrder(bookingId, deps, (current, at) => {
          const marked = markZipFailed(current, { reason, at });
          return marked.ok && marked.value.changed ? marked.value.order : null;
        });
      } catch {
        // The queue still retries or poisons the message; the state stays preparing.
      }
    }
    throw new BuildZipError(reason);
  };

  const photos = await allPhotos(bookingId, deps.repositories);
  if (photos === undefined) return failWith("storage_error");

  let written;
  try {
    written = await deps.store.writeZip(
      zipBlobName(bookingId),
      zipPieces(bookingId, deliveredPhotos(order, photos), deps.store, (c) => {
        code = c;
      }),
    );
  } catch {
    return failWith("unexpected");
  }
  if (!written.ok) {
    return failWith(code !== "unexpected" ? code : "storage_error");
  }

  const sizeBytes = written.value.size;
  const saved = await saveOrder(bookingId, deps, (current, at) => {
    const marked = markZipReady(current, { sizeBytes, at });
    return marked.ok && marked.value.changed ? marked.value.order : null;
  }).catch(() => null);
  if (saved === null) return failWith("storage_error");
  note("ready", saved === "saved" ? "ready" : "skipped");
  return saved === "saved" ? "ready" : "skipped";
}
