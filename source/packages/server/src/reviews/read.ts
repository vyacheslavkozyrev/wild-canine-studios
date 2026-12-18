import {
  publishedReviews,
  reviewAverage,
  reviewDisclosureKeys,
  reviewLinkState,
  type BookingDocument,
  type GalleryDocument,
  type ReviewDocument,
  type ReviewDisclosureKey,
} from "@wcs/core";
import { fail, guarded, type ReadResult } from "../content/read-result.js";
import { linkSecretOf } from "../gallery/publish.js";
import type { Repositories } from "../repositories/types.js";
import { signFormOpened } from "./form-stamp.js";
import { hashReviewToken, reviewTokenMatches } from "./token.js";

// The public read functions of F-22 (AC-008 to AC-011, AC-031, AC-037,
// AC-038). The page calls them; nobody else. Nothing here reads a clock (the
// caller passes `now`), logs, or returns an email, a booking id, a hash or the
// token.

/** A token longer than this cannot be one of ours; it is `invalid` unread. */
const MAX_TOKEN_LENGTH = 200;

export type ReviewFormState =
  /** The form opens: `formOpened` is the signed timestamp to send back. */
  | {
      readonly kind: "open";
      readonly language: "en" | "es";
      readonly formOpened: string;
    }
  /** The gallery is closed: a notice, no form. */
  | { readonly kind: "closed"; readonly language: "en" | "es" }
  /** Submitted, published or removed: the thank-you page. */
  | { readonly kind: "received"; readonly language: "en" | "es" }
  /** Unknown, malformed or replaced: one answer for all three. */
  | { readonly kind: "invalid" };

export interface ReviewReadContext {
  readonly repositories: Repositories;
  /** The secret the timestamp is signed with; defaults to `GALLERY_COOKIE_SECRET`. */
  readonly linkSecret?: string | undefined;
}

const unavailable = fail("unavailable", "review");

/** The gallery's dates as `core` takes them; deleted photos count as closed. */
function datesOf(gallery: GalleryDocument | null, now: Date) {
  if (
    gallery === null ||
    gallery.photosDeletedAt !== undefined ||
    now.getTime() >= Date.parse(gallery.deleteAfter)
  )
    return undefined;
  const { reopenedUntil } = gallery;
  return {
    publishedAt: new Date(gallery.publishedAt),
    closesAt: new Date(gallery.closesAt),
    deleteAfter: new Date(gallery.deleteAfter),
    ...(reopenedUntil === undefined
      ? {}
      : { reopenedUntil: new Date(reopenedUntil) }),
  };
}

/** The link as it stands at `now`, with the stored review and booking when it is not invalid. */
export type ResolvedReviewLink =
  | { readonly kind: "invalid" }
  | {
      readonly kind: "received" | "closed" | "open";
      readonly language: "en" | "es";
      readonly review: ReviewDocument;
      readonly booking: BookingDocument;
    };

/** Finds the review of a token and its state; shared by the read and the submit. */
export async function resolveReviewLink(
  token: string,
  now: Date,
  repositories: Repositories,
): Promise<ReadResult<ResolvedReviewLink>> {
  const invalid: ReadResult<ResolvedReviewLink> = {
    ok: true,
    value: { kind: "invalid" },
  };
  if (token === "" || token.length > MAX_TOKEN_LENGTH) return invalid;
  const found = await repositories.reviews.getByTokenHash(
    hashReviewToken(token),
  );
  if (!found.ok) return found;
  const review = found.value;
  if (review === null || !reviewTokenMatches(token, review.invitationTokenHash))
    return invalid;
  const { language } = review;
  const booking = await repositories.bookings.get(review.bookingId);
  if (!booking.ok) return booking;
  if (booking.value === null) return invalid;
  if (review.status !== "invited") {
    return {
      ok: true,
      value: {
        kind: "received",
        language,
        review,
        booking: booking.value,
      },
    };
  }
  const gallery = await repositories.galleries.getByBooking(review.bookingId);
  if (!gallery.ok) return gallery;
  const state = reviewLinkState(
    review,
    datesOf(gallery.value, now),
    booking.value.status,
    now,
  );
  return {
    ok: true,
    value: {
      kind: state === "open" ? "open" : "closed",
      language,
      review,
      booking: booking.value,
    },
  };
}

/** What the link shows at `now`. Creates and changes nothing. */
export async function readReviewForm(
  token: string,
  now: Date,
  context: ReviewReadContext,
): Promise<ReadResult<ReviewFormState>> {
  try {
    const resolved = await resolveReviewLink(token, now, context.repositories);
    if (!resolved.ok) return resolved;
    const link = resolved.value;
    if (link.kind === "invalid")
      return { ok: true, value: { kind: "invalid" } };
    const { language } = link;
    if (link.kind !== "open")
      return { ok: true, value: { kind: link.kind, language } };
    const secret = linkSecretOf(context);
    if (secret === undefined) return unavailable;
    return {
      ok: true,
      value: {
        kind: "open",
        language,
        formOpened: signFormOpened(now, secret),
      },
    };
  } catch {
    return unavailable;
  }
}

/** One published review as the reviews page shows it. */
export interface PublishedReviewView {
  readonly shownName: string;
  readonly rating: number;
  readonly text: string;
  readonly language: "en" | "es";
  /** When it was written (ISO). */
  readonly submittedAt: string;
  readonly disclosures: readonly ReviewDisclosureKey[];
}

export interface PublishedReviews {
  /** One decimal, or `undefined` with no review. */
  readonly average: number | undefined;
  readonly count: number;
  /** Newest first. */
  readonly reviews: readonly PublishedReviewView[];
}

/** The published reviews, newest first, with the average. Cache tag: `REVIEWS_TAG`. */
export async function readPublishedReviews(
  repositories: Repositories,
): Promise<ReadResult<PublishedReviews>> {
  const listed = await guarded("review", () => repositories.reviews.list());
  if (!listed.ok) return listed;
  const published = publishedReviews(listed.value);
  return {
    ok: true,
    value: {
      average: reviewAverage(published),
      count: published.length,
      reviews: published.map(({ submission }) => ({
        shownName: submission.shownName,
        rating: submission.rating,
        text: submission.text,
        language: submission.language,
        submittedAt: submission.submittedAt,
        disclosures: reviewDisclosureKeys(submission),
      })),
    },
  };
}
