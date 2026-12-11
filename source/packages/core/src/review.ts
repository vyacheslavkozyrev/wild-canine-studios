import type {
  Booking,
  Review,
  ReviewRemovalReason,
  ReviewSubmission,
} from "./entities.js";
import { err, ok, type Result } from "./result.js";

/** The removal reasons of the review policy (F-04 AC-038). */
export const REVIEW_REMOVAL_REASONS = [
  "spam",
  "abuse",
  "threat",
  "private_information",
  "unrelated",
] as const satisfies readonly ReviewRemovalReason[];

export type ReviewActor = "client" | "photographer";

export type ReviewChange =
  | { readonly event: "submit"; readonly submission: ReviewSubmission }
  | { readonly event: "publish" }
  | { readonly event: "remove"; readonly reason: unknown };

export function isReviewRemovalReason(
  value: unknown,
): value is ReviewRemovalReason {
  return (REVIEW_REMOVAL_REASONS as readonly unknown[]).includes(value);
}

/**
 * A booking with a referral got the referral discount, so its review always
 * says so, whatever the form said (F-04 AC-039).
 */
export function withReferralDisclosure(
  submission: ReviewSubmission,
  booking: Pick<Booking, "referral">,
): ReviewSubmission {
  if (booking.referral === undefined) return submission;
  return {
    ...submission,
    disclosures: { ...submission.disclosures, receivedDiscountOrGift: true },
  };
}

const ACTOR: Record<ReviewChange["event"], ReviewActor> = {
  submit: "client",
  publish: "photographer",
  remove: "photographer",
};

/**
 * Applies one change: invited → submitted (client, once), submitted →
 * published, submitted or published → removed with a policy reason
 * (photographer). The submission is never changed after it is stored
 * (F-04 AC-037, AC-038).
 */
export function changeReview(
  review: Review,
  change: ReviewChange,
  actor: ReviewActor,
  booking: Pick<Booking, "referral">,
): Result<Review> {
  if (actor !== ACTOR[change.event]) return err("actor_not_allowed");
  const base = {
    id: review.id,
    bookingId: review.bookingId,
    invitationTokenHash: review.invitationTokenHash,
  };
  switch (change.event) {
    case "submit":
      if (review.status !== "invited") return err("transition_not_allowed");
      return ok({
        ...base,
        status: "submitted",
        submission: withReferralDisclosure(change.submission, booking),
      });
    case "publish":
      if (review.status !== "submitted") return err("transition_not_allowed");
      return ok({
        ...base,
        status: "published",
        submission: review.submission,
      });
    case "remove":
      if (review.status !== "submitted" && review.status !== "published") {
        return err("transition_not_allowed");
      }
      if (!isReviewRemovalReason(change.reason)) {
        return err("removal_reason_invalid", ["reason"]);
      }
      return ok({
        ...base,
        status: "removed",
        submission: review.submission,
        removalReason: change.reason,
      });
  }
}
