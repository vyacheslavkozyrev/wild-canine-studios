// The browser's call to the admin review routes (F-22 AC-024): it answers `ok` or a code, and
// never throws.

const REQUEST_TIMEOUT_MS = 15_000;

export type ReviewChangeOutcome =
  { readonly ok: true } | { readonly ok: false; readonly code: string };

/** The admin route of one review change. */
function reviewPath(id: string, action: "publish" | "remove"): string {
  return `/api/admin/reviews/${encodeURIComponent(id)}/${action}`;
}

async function post(
  id: string,
  action: "publish" | "remove",
  body?: unknown,
): Promise<ReviewChangeOutcome> {
  try {
    const response = await fetch(reviewPath(id, action), {
      method: "POST",
      headers:
        body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (response.ok) return { ok: true };
    const answer = (await response.json()) as unknown;
    const code =
      typeof answer === "object" && answer !== null && "error" in answer
        ? String(answer.error)
        : "unavailable";
    return { ok: false, code };
  } catch {
    return { ok: false, code: "unavailable" };
  }
}

/** Publishes a waiting review. */
export function publishReviewRequest(id: string): Promise<ReviewChangeOutcome> {
  return post(id, "publish");
}

/** Removes a review for one policy reason. */
export function removeReviewRequest(
  id: string,
  reason: string,
): Promise<ReviewChangeOutcome> {
  return post(id, "remove", { reason });
}
