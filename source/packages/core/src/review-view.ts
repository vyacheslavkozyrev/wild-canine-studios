import type {
  ReviewDocument,
  StoredReviewSubmission,
} from "./review-documents.js";

// Read models of F-22: what the public reviews page and the admin Reviews
// section show. Pure: no clock, no I/O.

/** A disclosure line of a published review; the page maps each key to a text. */
export type ReviewDisclosureKey = "discountOrGift" | "businessConnection";

export type PublishedReviewDocument = ReviewDocument & {
  readonly status: "published";
  readonly submission: StoredReviewSubmission;
};

export type SubmittedReviewDocument = ReviewDocument & {
  readonly submission: StoredReviewSubmission;
};

function isPublished(
  review: ReviewDocument,
): review is PublishedReviewDocument {
  return review.status === "published" && review.submission !== undefined;
}

function hasSubmission(
  review: ReviewDocument,
): review is SubmittedReviewDocument {
  return review.submission !== undefined;
}

function byTime(a: string, b: string): number {
  return new Date(a).getTime() - new Date(b).getTime();
}

/** Only published reviews, newest first (the id breaks a tie). */
export function publishedReviews(
  reviews: readonly ReviewDocument[],
): PublishedReviewDocument[] {
  return reviews
    .filter(isPublished)
    .sort(
      (a, b) =>
        byTime(b.submission.submittedAt, a.submission.submittedAt) ||
        a.id.localeCompare(b.id),
    );
}

/**
 * The average rating of the published reviews, rounded to one decimal, or
 * `undefined` with none (the page then shows no average).
 */
export function reviewAverage(
  reviews: readonly ReviewDocument[],
): number | undefined {
  const published = reviews.filter(isPublished);
  if (published.length === 0) return undefined;
  const total = published.reduce((sum, r) => sum + r.submission.rating, 0);
  return Math.round((total * 10) / published.length) / 10;
}

/** The disclosure lines to show next to a review; none when it has neither. */
export function reviewDisclosureKeys(
  submission: Pick<StoredReviewSubmission, "disclosures">,
): ReviewDisclosureKey[] {
  const keys: ReviewDisclosureKey[] = [];
  if (submission.disclosures.receivedDiscountOrGift)
    keys.push("discountOrGift");
  if (submission.disclosures.connectedToBusiness) {
    keys.push("businessConnection");
  }
  return keys;
}

/**
 * The admin list: waiting for a check first (oldest first), then published,
 * then removed (newest first). Invited reviews have no text and are left out.
 */
export function adminReviewOrder(
  reviews: readonly ReviewDocument[],
): SubmittedReviewDocument[] {
  const rank = { submitted: 0, published: 1, removed: 2 } as const;
  return reviews
    .filter(hasSubmission)
    .filter((r) => r.status !== "invited")
    .sort((a, b) => {
      const ra = rank[a.status as keyof typeof rank];
      const rb = rank[b.status as keyof typeof rank];
      if (ra !== rb) return ra - rb;
      const diff = byTime(a.submission.submittedAt, b.submission.submittedAt);
      const ordered = a.status === "submitted" ? diff : -diff;
      return ordered || a.id.localeCompare(b.id);
    });
}

/** The count of reviews waiting for a check (`submitted`). */
export function reviewsWaiting(reviews: readonly ReviewDocument[]): number {
  return reviews.filter((r) => r.status === "submitted").length;
}
