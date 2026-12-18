import type { BookingStatus, Instant, SessionGallery } from "./entities.js";
import { isGalleryOpen } from "./gallery.js";
import { reviewDocumentId, type ReviewDocument } from "./review-documents.js";
import { err, ok, type Result } from "./result.js";

export type ReviewLinkState = "open" | "closed" | "invalid" | "received";

/**
 * A new review waiting for the client, for a delivered booking only; a
 * declined, cancelled, expired or not yet delivered booking has none
 * (F-22 AC-004).
 */
export function newInvitedReview(
  booking: { readonly id: string; readonly status: BookingStatus },
  language: "en" | "es",
  tokenHash: string,
  now: Instant,
): Result<ReviewDocument> {
  if (booking.status !== "delivered") {
    return err("transition_not_allowed", ["status"]);
  }
  const at = now.toISOString();
  return ok({
    id: reviewDocumentId(booking.id),
    type: "review",
    bookingId: booking.id,
    language,
    invitationTokenHash: tokenHash,
    invitation: {},
    status: "invited",
    createdAt: at,
    updatedAt: at,
    version: 0,
  });
}

/**
 * What the link shows. No review (unknown, malformed or replaced token) is
 * `invalid`, with no hint of the cause; a submitted, published or removed
 * review is `received`; an invited one is `open` while the gallery is open
 * and `closed` after (F-22 AC-009, AC-010, AC-011).
 */
export function reviewLinkState(
  review: Pick<ReviewDocument, "status"> | undefined,
  gallery:
    | Pick<
        SessionGallery,
        "publishedAt" | "closesAt" | "reopenedUntil" | "deleteAfter"
      >
    | undefined,
  bookingStatus: BookingStatus,
  now: Instant,
): ReviewLinkState {
  if (review === undefined) return "invalid";
  if (review.status !== "invited") return "received";
  if (gallery === undefined) return "closed";
  const open = isGalleryOpen(gallery, bookingStatus, now);
  return open.ok && open.value ? "open" : "closed";
}

/** The admin can resend only while the review is still `invited` (F-22 AC-005). */
export function canResendInvitation(
  review: Pick<ReviewDocument, "status">,
): Result<true> {
  return review.status === "invited"
    ? ok(true)
    : err("transition_not_allowed", ["status"]);
}

/** A resend: the new token hash replaces the old one, so the old link stops working. */
export function resendInvitation(
  review: ReviewDocument,
  tokenHash: string,
  now: Instant,
): Result<ReviewDocument> {
  const allowed = canResendInvitation(review);
  if (!allowed.ok) return allowed;
  return ok({
    ...review,
    invitationTokenHash: tokenHash,
    invitation: {},
    updatedAt: now.toISOString(),
    version: review.version + 1,
  });
}
