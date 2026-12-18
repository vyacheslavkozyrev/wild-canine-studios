import { z } from "zod";
import type {
  Review,
  ReviewRemovalReason,
  ReviewSubmission,
} from "./entities.js";
import {
  documentTime,
  documentType,
  missingOr,
  text,
} from "./document-schema.js";
import { REVIEW_REMOVAL_REASONS } from "./review.js";
import type { Result } from "./result.js";
import { parseWith } from "./validate.js";

// The review document of F-22 (architecture §3, decision 49): one per booking
// in the `bookings` container with `type: "review"`. It holds the token hash
// only, never the link token.

export const REVIEW_STATUSES = [
  "invited",
  "submitted",
  "published",
  "removed",
] as const;

/** The invitation email: sent time, or a short failure code, never free text. */
export interface ReviewInvitation {
  readonly sentAt?: string | undefined;
  readonly failureCode?: string | undefined;
}

/** A stored submission: the same as `ReviewSubmission`, the time as text. */
export interface StoredReviewSubmission extends Omit<
  ReviewSubmission,
  "submittedAt"
> {
  readonly submittedAt: string;
}

export interface ReviewDocument {
  readonly id: string;
  readonly type: "review";
  readonly bookingId: string;
  /** The language of the booking, and of the form unless the client changes it. */
  readonly language: "en" | "es";
  /** SHA-256 of the link token. */
  readonly invitationTokenHash: string;
  readonly invitation: ReviewInvitation;
  readonly status: (typeof REVIEW_STATUSES)[number];
  readonly submission?: StoredReviewSubmission | undefined;
  readonly removalReason?: ReviewRemovalReason | undefined;
  readonly createdAt: string;
  readonly updatedAt: string;
  /** For the conditional write: two submits with one token store one review. */
  readonly version: number;
}

const count = z
  .number({ error: missingOr("invalid_count") })
  .refine((value) => Number.isSafeInteger(value) && value >= 0, {
    error: "invalid_count",
  });

const code = z
  .string("invalid_input")
  .regex(/^[a-z][a-z0-9_]*$/, "invalid_input");

const invitationSchema = z.object(
  { sentAt: documentTime.optional(), failureCode: code.optional() },
  "required",
);

const submissionSchema = z.object(
  {
    shownName: text.max(60, "too_long"),
    rating: z
      .int("invalid_rating")
      .min(1, "invalid_rating")
      .max(5, "invalid_rating"),
    text: text.min(10, "too_short").max(2000, "too_long"),
    disclosures: z.object(
      {
        receivedDiscountOrGift: z.boolean("required"),
        connectedToBusiness: z.boolean("required"),
      },
      "required",
    ),
    language: z.enum(["en", "es"], "invalid_language"),
    submittedAt: documentTime,
  },
  "required",
);

export const reviewDocumentSchema = z
  .object(
    {
      id: text,
      type: documentType("review"),
      bookingId: text,
      language: z.enum(["en", "es"], "invalid_language"),
      invitationTokenHash: text,
      invitation: invitationSchema,
      status: z.enum(REVIEW_STATUSES, "invalid_input"),
      submission: submissionSchema.optional(),
      removalReason: z
        .enum(REVIEW_REMOVAL_REASONS, "removal_reason_invalid")
        .optional(),
      createdAt: documentTime,
      updatedAt: documentTime,
      version: count,
    },
    "required",
  )
  .superRefine((review, context) => {
    const submitted = review.status !== "invited";
    if (submitted !== (review.submission !== undefined)) {
      context.addIssue({
        code: "custom",
        path: ["submission"],
        message: submitted ? "required" : "invalid_input",
      });
    }
    if (
      (review.status === "removed") !==
      (review.removalReason !== undefined)
    ) {
      context.addIssue({
        code: "custom",
        path: ["removalReason"],
        message: review.status === "removed" ? "required" : "invalid_input",
      });
    }
  });

/** Checks the shape of a stored review document. */
export function validateReviewDocument(input: unknown): Result<ReviewDocument> {
  return parseWith(reviewDocumentSchema, input) as Result<ReviewDocument>;
}

/** The id of a booking's review document. */
export function reviewDocumentId(bookingId: string): string {
  return `review-${bookingId}`;
}

/** The state-machine view of a stored review (`changeReview` input). */
export function reviewFromDocument(document: ReviewDocument): Review {
  const base = {
    id: document.id,
    bookingId: document.bookingId,
    invitationTokenHash: document.invitationTokenHash,
  };
  const { submission } = document;
  if (document.status === "invited" || submission === undefined) {
    return { ...base, status: "invited" };
  }
  const full: ReviewSubmission = {
    ...submission,
    submittedAt: new Date(submission.submittedAt),
  };
  if (document.status === "removed" && document.removalReason !== undefined) {
    return {
      ...base,
      status: "removed",
      submission: full,
      removalReason: document.removalReason,
    };
  }
  return {
    ...base,
    status: document.status === "published" ? "published" : "submitted",
    submission: full,
  };
}

/** The stored document after `changeReview` gave `review`; the version goes up by one. */
export function documentFromReview(
  document: ReviewDocument,
  review: Review,
  now: Date,
): ReviewDocument {
  const base = {
    ...document,
    status: review.status,
    updatedAt: now.toISOString(),
    version: document.version + 1,
  };
  if (review.status === "invited") return base;
  const submission: StoredReviewSubmission = {
    ...review.submission,
    submittedAt: review.submission.submittedAt.toISOString(),
  };
  return review.status === "removed"
    ? { ...base, submission, removalReason: review.removalReason }
    : { ...base, submission };
}
