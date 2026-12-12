import { randomUUID } from "node:crypto";
import {
  createOriginalStore,
  createPreviewQueue,
  createPreviewStore,
  type OriginalStore,
  type PreviewQueue,
  type PreviewStore,
} from "@wcs/server";
import { contentRepositories } from "../../../site/content";
import { adminJson } from "./admin-endpoint";

// What the session photo routes share (F-17 AC-004, AC-005, AC-007, AC-013,
// AC-031, AC-041, AC-043): the dependencies of the server functions and the
// answer to their codes. A route checks the shape of the request only; every
// rule is `core`'s, through the server function. No answer holds a file name,
// a link or a value.

/** The path segments of a session photo route. */
export interface PhotoContext {
  readonly params: Promise<{ id: string; photoId?: string }>;
}

export interface PhotoStores {
  readonly originals: OriginalStore;
  readonly previews: PreviewStore;
  readonly queue: PreviewQueue;
}

let stores: PhotoStores | undefined;

/** Uses `stored` from now on (the tests' in-memory ones). */
export function setPhotoStores(stored: PhotoStores): void {
  stores = stored;
}

/** The stores and the queue, built from the environment on the first call. */
export function photoStores(): PhotoStores {
  stores ??= {
    originals: createOriginalStore(process.env),
    previews: createPreviewStore(process.env),
    queue: createPreviewQueue(process.env),
  };
  return stores;
}

/** What the upload, change and read functions are given. */
export function photoContext() {
  return {
    repositories: contentRepositories(),
    ...photoStores(),
    now: new Date(),
    newId: () => randomUUID(),
  };
}

/**
 * The answer to a photo function's code: 404 `not_found`; 409 for a refusal
 * by the state of the booking or of the photo; 400 `invalid_input`; 503
 * `unavailable`. A code the table does not know is 503, never a guess.
 */
export function photoResult(
  outcome:
    | { readonly ok: true; readonly value?: unknown }
    | { readonly ok: false; readonly error: string },
): Response {
  if (outcome.ok) return adminJson(outcome.value ?? {});
  const { error } = outcome;
  switch (error) {
    case "not_found":
      return adminJson({ error }, 404);
    case "invalid_input":
      return adminJson({ error }, 400);
    case "booking_closed_to_uploads":
    case "not_uploading":
    case "original_missing":
    case "retry_not_allowed":
    case "gallery_published":
      return adminJson({ error }, 409);
    default:
      return adminJson({ error: "unavailable" }, 503);
  }
}

/**
 * Whether the photo of the path belongs to the booking of the path: a photo
 * of another booking is `not_found` before any function runs (AC-043).
 */
export async function photoOfBooking(
  context: PhotoContext,
): Promise<
  | { readonly ok: true; readonly bookingId: string; readonly photoId: string }
  | { readonly ok: false; readonly response: Response }
> {
  const { id, photoId = "" } = await context.params;
  const found = await contentRepositories().photos.get(photoId);
  if (!found.ok) {
    return {
      ok: false,
      response: photoResult({ ok: false, error: "unavailable" }),
    };
  }
  if (found.value === null || found.value.bookingId !== id) {
    return {
      ok: false,
      response: photoResult({ ok: false, error: "not_found" }),
    };
  }
  return { ok: true, bookingId: id, photoId };
}
