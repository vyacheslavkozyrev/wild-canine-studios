import {
  adminReviewOrder,
  changeReview,
  documentFromReview,
  err,
  newInvitedReview,
  resendInvitation,
  reviewDisclosureKeys,
  reviewFromDocument,
  reviewsWaiting,
  type DomainError,
  type ReviewDisclosureKey,
  type ReviewDocument,
} from "@wcs/core";
import type { Revalidate } from "../content/change.js";
import { guarded, type ReadResult } from "../content/read-result.js";
import { REVIEWS_TAG } from "../content/tags.js";
import type { Repositories, RepositoryError } from "../repositories/types.js";
import {
  emailInvitation,
  type ReviewInvitationContext,
  type ReviewInvitationResult,
} from "./invitation.js";
import { newReviewToken } from "./token.js";

// The admin functions of F-22 (AC-005, AC-022 to AC-026, AC-028, AC-029,
// AC-041). Every state change goes through `changeReview` in `core`. No
// function here edits a stored submission (AC-026). The routes check the admin
// role; nothing here returns an email, a token or a hash, and nothing logs.

export type ReviewAdminResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: RepositoryError | DomainError };

/** One review as the admin list shows it. */
export interface AdminReviewView {
  readonly id: string;
  readonly status: "submitted" | "published" | "removed";
  readonly shownName: string;
  readonly rating: number;
  readonly text: string;
  readonly language: "en" | "es";
  /** When it was written (ISO). */
  readonly submittedAt: string;
  readonly disclosures: readonly ReviewDisclosureKey[];
  readonly removalReason?: ReviewDocument["removalReason"];
  /** When it was removed (ISO); only on a removed review. */
  readonly removedAt?: string;
}

export interface AdminReviewList {
  /** `submitted`, oldest first. */
  readonly waiting: readonly AdminReviewView[];
  readonly published: readonly AdminReviewView[];
  readonly removed: readonly AdminReviewView[];
}

export async function listReviews(
  repositories: Repositories,
): Promise<ReadResult<AdminReviewList>> {
  const listed = await guarded("review", () => repositories.reviews.list());
  if (!listed.ok) return listed;
  const views: AdminReviewView[] = adminReviewOrder(listed.value).map(
    ({ id, status, submission, removalReason, updatedAt }) => ({
      id,
      status: status as AdminReviewView["status"],
      shownName: submission.shownName,
      rating: submission.rating,
      text: submission.text,
      language: submission.language,
      submittedAt: submission.submittedAt,
      disclosures: reviewDisclosureKeys(submission),
      ...(removalReason !== undefined && { removalReason }),
      ...(status === "removed" && { removedAt: updatedAt }),
    }),
  );
  const of = (status: AdminReviewView["status"]) =>
    views.filter((view) => view.status === status);
  return {
    ok: true,
    value: {
      waiting: of("submitted"),
      published: of("published"),
      removed: of("removed"),
    },
  };
}

/** The count of reviews waiting for a check: the navigation badge and F-23. */
export async function reviewsWaitingCount(
  repositories: Repositories,
): Promise<ReadResult<number>> {
  const listed = await guarded("review", () => repositories.reviews.list());
  return listed.ok ? { ok: true, value: reviewsWaiting(listed.value) } : listed;
}

export interface ReviewChangeContext {
  readonly repositories: Repositories;
  readonly now: Date;
  readonly revalidate?: Revalidate | undefined;
}

const unavailable: ReviewAdminResult<never> = {
  ok: false,
  error: { code: "unavailable", documentType: "review" },
};

/**
 * Applies a photographer's change through `core`. A review already in the
 * target state is returned as it is, with no second write and no second
 * revalidation (AC-029). One reload on a conflict.
 */
async function changeStored(
  id: string,
  change:
    | { readonly event: "publish" }
    | { readonly event: "remove"; readonly reason: unknown },
  context: ReviewChangeContext,
): Promise<ReviewAdminResult<ReviewDocument>> {
  const { repositories, now } = context;
  const target = change.event === "publish" ? "published" : "removed";
  try {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const found = await repositories.reviews.get(id);
      if (!found.ok) return found;
      const stored = found.value;
      if (stored === null) {
        return err("not_found", ["id"]);
      }
      const review = reviewFromDocument(stored);
      const changed = changeReview(
        review,
        change,
        "photographer",
        // Only the client's submit reads the referral.
        {},
      );
      if (stored.status === target && !changed.ok) {
        // A repeated request returns the current state; a bad reason is still refused.
        if (changed.error.code !== "removal_reason_invalid") {
          return { ok: true, value: stored };
        }
      }
      if (!changed.ok) return changed;
      const written = await repositories.reviews.put(
        documentFromReview(stored, changed.value, now),
        stored.version,
      );
      if (written.ok) {
        await context.revalidate?.([REVIEWS_TAG]);
        return written;
      }
      if (written.error.code !== "conflict") return written;
    }
    return unavailable;
  } catch {
    return unavailable;
  }
}

/** Publishes a `submitted` review (AC-023, AC-025). */
export function publishReview(
  id: string,
  context: ReviewChangeContext,
): Promise<ReviewAdminResult<ReviewDocument>> {
  return changeStored(id, { event: "publish" }, context);
}

/** Removes a `submitted` or `published` review for one policy reason (AC-024). */
export function removeReview(
  id: string,
  reason: unknown,
  context: ReviewChangeContext,
): Promise<ReviewAdminResult<ReviewDocument>> {
  return changeStored(id, { event: "remove", reason }, context);
}

/**
 * Resends the invitation of a delivered booking (AC-005). With no review yet it
 * creates one through the same path as the paid path; an `invited` review gets
 * a new token, so the old link stops working; any other review is refused.
 */
export async function resendReviewInvitation(
  bookingId: string,
  context: ReviewInvitationContext,
): Promise<ReviewAdminResult<ReviewInvitationResult>> {
  const { repositories, now } = context;
  try {
    const booking = await repositories.bookings.get(bookingId);
    if (!booking.ok) return booking;
    if (booking.value === null) return err("not_found", ["bookingId"]);
    const existing = await repositories.reviews.getByBooking(bookingId);
    if (!existing.ok) return existing;
    const { token, hash } = newReviewToken();

    if (existing.value === null) {
      const created = newInvitedReview(
        booking.value,
        booking.value.language,
        hash,
        now,
      );
      if (!created.ok) return created;
      const stored = await repositories.reviews.put(created.value, null);
      if (!stored.ok) return stored;
    } else {
      const renewed = resendInvitation(existing.value, hash, now);
      if (!renewed.ok) return renewed;
      const stored = await repositories.reviews.put(
        renewed.value,
        existing.value.version,
      );
      if (!stored.ok) return stored;
    }
    return {
      ok: true,
      value: await emailInvitation(booking.value, token, context),
    };
  } catch {
    return unavailable;
  }
}

/** The invitation as the admin photos page shows it (AC-003, AC-005). */
export interface InvitationView {
  readonly status: "none" | "invited" | "submitted" | "published" | "removed";
  readonly sentAt?: string | undefined;
  readonly failureCode?: string | undefined;
  /** When the client submitted the review (ISO); only for a submitted, published or removed review. */
  readonly submittedAt?: string | undefined;
  /** Resend is allowed: no review yet, or still `invited`. */
  readonly canResend: boolean;
}

export async function readInvitation(
  bookingId: string,
  repositories: Repositories,
): Promise<ReadResult<InvitationView>> {
  const found = await guarded("review", () =>
    repositories.reviews.getByBooking(bookingId),
  );
  if (!found.ok) return found;
  const review = found.value;
  if (review === null) {
    return { ok: true, value: { status: "none", canResend: true } };
  }
  return {
    ok: true,
    value: {
      status: review.status,
      sentAt: review.invitation.sentAt,
      failureCode: review.invitation.failureCode,
      submittedAt:
        review.status === "invited"
          ? undefined
          : review.submission?.submittedAt,
      canResend: review.status === "invited",
    },
  };
}
