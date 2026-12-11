import { z } from "zod";
import type { Instant, ReviewSubmission } from "../entities.js";
import type { Result } from "../result.js";
import { parseWith } from "../validate.js";

export const REVIEW_TEXT_MAX = 2000;
export const REVIEW_NAME_MAX = 60;

const text = (max: number) =>
  z.string("required").trim().min(1, "required").max(max, "too_long");

/** The review form; `now` becomes the submission time. */
export function reviewSubmissionSchema(now: Instant) {
  return z
    .object({
      rating: z
        .int("invalid_rating")
        .min(1, "invalid_rating")
        .max(5, "invalid_rating"),
      text: text(REVIEW_TEXT_MAX),
      shownName: text(REVIEW_NAME_MAX),
      disclosures: z.object(
        {
          receivedDiscountOrGift: z.boolean("required"),
          connectedToBusiness: z.boolean("required"),
        },
        "required",
      ),
      adultConfirmed: z.literal(true, "age_not_confirmed"),
    })
    .transform((form): ReviewSubmission => ({
      rating: form.rating,
      text: form.text,
      shownName: form.shownName,
      disclosures: form.disclosures,
      submittedAt: now,
    }));
}

export function validateReviewSubmission(
  input: unknown,
  now: Instant,
): Result<ReviewSubmission> {
  return parseWith(reviewSubmissionSchema(now), input);
}
