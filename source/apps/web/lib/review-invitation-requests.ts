// The browser's call to resend the review invitation (F-22 AC-005): the admin-only route
// answers `sent`, `skipped` or `failed` with a reason code; the helper never throws and never
// carries a link or a token.

const REQUEST_TIMEOUT_MS = 15_000;

export type ResendOutcome =
  | { readonly kind: "sent" }
  | { readonly kind: "skipped" }
  | { readonly kind: "failed"; readonly code: string }
  | { readonly kind: "refused"; readonly code: string };

/** The admin route that resends the invitation of one booking. */
function resendPath(bookingId: string): string {
  return `/api/admin/bookings/${encodeURIComponent(bookingId)}/review-invitation/resend`;
}

/** Sends the invitation again; a refusal carries the route's error code. */
export async function resendReviewInvitationRequest(
  bookingId: string,
): Promise<ResendOutcome> {
  try {
    const response = await fetch(resendPath(bookingId), {
      method: "POST",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const answer = (await response.json()) as unknown;
    const body =
      typeof answer === "object" && answer !== null
        ? (answer as Record<string, unknown>)
        : {};
    if (!response.ok) {
      return {
        kind: "refused",
        code: typeof body["error"] === "string" ? body["error"] : "unavailable",
      };
    }
    if (body["status"] === "failed") {
      return {
        kind: "failed",
        code: typeof body["reason"] === "string" ? body["reason"] : "unknown",
      };
    }
    return { kind: body["status"] === "skipped" ? "skipped" : "sent" };
  } catch {
    return { kind: "refused", code: "unavailable" };
  }
}
