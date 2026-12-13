// The browser's calls to the photo routes of a session (F-17 AC-030, AC-033,
// AC-035, AC-041): the admin-only API; each answers `undefined` or `false` when
// the call did not work, and never throws.

/** A call that has not answered by then counts as failed. */
const REQUEST_TIMEOUT_MS = 10_000;

/** The photo routes of a session. */
export function photosPath(bookingId: string): string {
  return `/api/admin/bookings/${encodeURIComponent(bookingId)}/photos`;
}

/** One page of the list (1-based), or `undefined` when it could not be read. */
export async function readPhotoPage<T>(
  bookingId: string,
  page: number,
): Promise<T | undefined> {
  try {
    const response = await fetch(`${photosPath(bookingId)}?page=${page}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) return undefined;
    return (await response.json()) as T;
  } catch {
    return undefined;
  }
}

async function send(path: string, method: "POST" | "DELETE"): Promise<boolean> {
  try {
    return (
      await fetch(path, {
        method,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
    ).ok;
  } catch {
    return false;
  }
}

/** Removes one photo; whether it went. */
export function removeSessionPhoto(
  bookingId: string,
  photoId: string,
): Promise<boolean> {
  return send(
    `${photosPath(bookingId)}/${encodeURIComponent(photoId)}`,
    "DELETE",
  );
}

/** Queues the preview of one failed photo again; whether it was queued. */
export function retrySessionPreview(
  bookingId: string,
  photoId: string,
): Promise<boolean> {
  return send(
    `${photosPath(bookingId)}/${encodeURIComponent(photoId)}/retry-preview`,
    "POST",
  );
}
