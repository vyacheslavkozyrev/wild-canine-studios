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

/** What resending or changing the password answers: the email's state, and the new password once. */
export interface AccessChangeResultValue {
  readonly email: { readonly state: string; readonly reason?: string };
  readonly password?: string;
}

export type AccessChangeOutcome =
  | { readonly ok: true; readonly value: AccessChangeResultValue }
  | { readonly ok: false; readonly code: string };

async function postGallery(
  bookingId: string,
  action: "resend" | "password",
  body?: unknown,
): Promise<AccessChangeOutcome> {
  try {
    const response = await fetch(`${galleryPath(bookingId)}/${action}`, {
      method: "POST",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ...(body === undefined
        ? {}
        : {
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          }),
    });
    const answer = (await response.json()) as unknown;
    if (response.ok) {
      return { ok: true, value: answer as AccessChangeResultValue };
    }
    const code =
      typeof answer === "object" && answer !== null && "error" in answer
        ? String(answer.error)
        : "unavailable";
    return { ok: false, code };
  } catch {
    return { ok: false, code: "unavailable" };
  }
}

/** Mails the link again (no password); or repeats a failed send, with the password the page holds. */
export function resendGalleryRequest(
  bookingId: string,
  afterFailure?: { readonly password: string | undefined },
): Promise<AccessChangeOutcome> {
  return postGallery(
    bookingId,
    "resend",
    afterFailure === undefined
      ? undefined
      : {
          afterFailure: true,
          ...(afterFailure.password === undefined
            ? {}
            : { password: afterFailure.password }),
        },
  );
}

/** Makes a new password and mails it; the answer holds it once. */
export function changeGalleryPasswordRequest(
  bookingId: string,
): Promise<AccessChangeOutcome> {
  return postGallery(bookingId, "password");
}
