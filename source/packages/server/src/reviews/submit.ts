import {
  changeReview,
  documentFromReview,
  isHoneypotFilled,
  reviewFromDocument,
  validateReviewSubmission,
  type DomainError,
} from "@wcs/core";
import type { EmailService } from "../email/send.js";
import { linkSecretOf } from "../gallery/publish.js";
import type { Repositories } from "../repositories/types.js";
import { resolveReviewLink } from "./read.js";
import { checkFormTiming, type ReviewSubmitGuard } from "./submit-guard.js";

// submitReview (F-22 AC-011, AC-013 to AC-015, AC-017 to AC-019, AC-041,
// AC-042, AC-044). The one change function of the public review form. A spam
// submit and a review that is already received get the same `received`
// answer as a real one, and store nothing. Nothing here logs; no name, text,
// token or address is returned in an error.

export interface ReviewSubmitInput {
  readonly rating: unknown;
  readonly text: unknown;
  readonly shownName: unknown;
  readonly disclosures: unknown;
  readonly language: unknown;
  readonly adultConfirmed: unknown;
  /** The signed form-open timestamp the form sent back. */
  readonly formOpened?: string | undefined;
  /** The hidden honeypot field. */
  readonly website?: string | undefined;
}

export interface ReviewSubmitContext {
  readonly repositories: Repositories;
  readonly email: Pick<EmailService, "sendEmail">;
  readonly guard: ReviewSubmitGuard;
  readonly now: Date;
  /** The trusted forwarding address of the client, when known. */
  readonly address?: string | undefined;
  /** Defaults to `GALLERY_COOKIE_SECRET`. */
  readonly linkSecret?: string | undefined;
  /** The origin of the admin link: `SITE_URL`, else the studio settings' site URL. */
  readonly siteUrl?: string | undefined;
}

export type ReviewSubmitResult =
  /** Stored, spam, or already received: one thank-you page for all three. */
  | { readonly result: "received" }
  | { readonly result: "closed" }
  | { readonly result: "invalid_link" }
  | { readonly result: "invalid"; readonly error: DomainError }
  | { readonly result: "too_many"; readonly retryAfterSeconds: number }
  | { readonly result: "unavailable" };

const RECEIVED: ReviewSubmitResult = { result: "received" };

/** Tells the studio; a failure never undoes the submit and nothing is thrown. */
async function notifyStudio(
  shownName: string,
  rating: number,
  context: ReviewSubmitContext,
): Promise<void> {
  try {
    let siteUrl = context.siteUrl;
    if (siteUrl === undefined) {
      const studio = await context.repositories.studioSettings.get();
      siteUrl = studio.ok ? studio.value?.siteUrl : undefined;
    }
    // Without a known origin the link is the bare path: the studio still hears of the review.
    const origin = siteUrl === undefined ? "" : siteUrl.replace(/\/+$/, "");
    await context.email.sendEmail({
      key: "review-submitted",
      language: "en",
      data: {
        clientName: shownName,
        rating: String(rating),
        adminLink: `${origin}/admin/reviews`,
      },
    });
  } catch {
    // The review is stored; the email service logged the failed send (F-09), and the admin list shows the review.
  }
}

export async function submitReview(
  token: string,
  input: ReviewSubmitInput,
  context: ReviewSubmitContext,
): Promise<ReviewSubmitResult> {
  const { repositories, guard, now } = context;
  try {
    const decision = guard.check(token, context.address);
    guard.record(token, context.address);
    if (!decision.allowed) {
      return {
        result: "too_many",
        retryAfterSeconds: decision.retryAfterSeconds,
      };
    }

    const resolved = await resolveReviewLink(token, now, repositories);
    if (!resolved.ok) return { result: "unavailable" };
    const link = resolved.value;
    if (link.kind === "invalid") return { result: "invalid_link" };
    if (link.kind === "received") return RECEIVED;
    if (link.kind === "closed") return { result: "closed" };

    const secret = linkSecretOf(context);
    if (secret === undefined) return { result: "unavailable" };
    if (
      isHoneypotFilled(input.website) ||
      checkFormTiming(input.formOpened, secret, now) !== "ok"
    ) {
      return RECEIVED;
    }

    const submission = validateReviewSubmission(
      {
        rating: input.rating,
        text: input.text,
        shownName: input.shownName,
        disclosures: input.disclosures,
        language: input.language,
        adultConfirmed: input.adultConfirmed,
      },
      now,
    );
    if (!submission.ok) return { result: "invalid", error: submission.error };

    const changed = changeReview(
      reviewFromDocument(link.review),
      { event: "submit", submission: submission.value },
      "client",
      link.booking,
    );
    if (!changed.ok) return RECEIVED;
    const document = documentFromReview(link.review, changed.value, now);
    const written = await repositories.reviews.put(
      document,
      link.review.version,
    );
    if (!written.ok) {
      // A conflict means another submit with this token won: nothing more is stored.
      return written.error.code === "conflict"
        ? RECEIVED
        : { result: "unavailable" };
    }

    await notifyStudio(
      submission.value.shownName,
      submission.value.rating,
      context,
    );
    return RECEIVED;
  } catch {
    return { result: "unavailable" };
  }
}
