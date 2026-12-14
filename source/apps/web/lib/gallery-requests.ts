// The browser's call to the gallery routes of a session (F-18 AC-001, AC-002): the admin-only
// API; it answers the result or a code, and never throws.

/** A call that has not answered by then counts as failed. */
const REQUEST_TIMEOUT_MS = 15_000;

/** What publishing answers once: the link and the one-time password (never stored here). */
export interface PublishedResult {
  readonly link: string;
  readonly password: string;
  readonly closesAt: string;
  readonly email: { readonly state: string; readonly reason?: string };
}

export type PublishOutcome =
  | { readonly ok: true; readonly value: PublishedResult }
  | { readonly ok: false; readonly code: string };

/** The gallery routes of a session. */
function galleryPath(bookingId: string): string {
  return `/api/admin/bookings/${encodeURIComponent(bookingId)}/gallery`;
}

/** Publishes the gallery of a booking. */
export async function publishGalleryRequest(
  bookingId: string,
): Promise<PublishOutcome> {
  try {
    const response = await fetch(`${galleryPath(bookingId)}/publish`, {
      method: "POST",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const body = (await response.json()) as unknown;
    if (response.ok) return { ok: true, value: body as PublishedResult };
    const code =
      typeof body === "object" && body !== null && "error" in body
        ? String(body.error)
        : "unavailable";
    return { ok: false, code };
  } catch {
    return { ok: false, code: "unavailable" };
  }
}
