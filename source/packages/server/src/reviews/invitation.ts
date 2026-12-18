import {
  newInvitedReview,
  type BookingDocument,
  type ReviewDocument,
} from "@wcs/core";
import type { EmailService, SendEmailReason } from "../email/send.js";
import { formatStudioDate } from "../gallery/publish.js";
import type { Repositories } from "../repositories/types.js";
import { newReviewToken, reviewLink } from "./token.js";

// The review invitation (F-22 AC-001 to AC-004, AC-006, AC-007). Created once
// per delivered booking, after the delivery email, from the shared paid path.
// The `invited` review is stored first, so a second call finds it and changes
// nothing; the email then goes out in the booking's language, and the sent
// time or a short failure code is recorded on the review. A failure is never
// thrown, so the payment and the delivery stand. The raw token appears only
// in the emailed link; nothing is logged.

export type ReviewInvitationFailure =
  "not_configured" | "send_failed" | "text_missing";

export type ReviewInvitationResult =
  | { readonly result: "sent" }
  | { readonly result: "skipped" }
  | { readonly result: "failed"; readonly reason: ReviewInvitationFailure };

export interface ReviewInvitationContext {
  readonly repositories: Repositories;
  readonly email: Pick<EmailService, "sendEmail">;
  readonly now: Date;
  /** The origin of the link: `SITE_URL`, else the studio settings' site URL. */
  readonly siteUrl?: string | undefined;
}

function failureOf(reason: SendEmailReason): ReviewInvitationFailure {
  if (reason === "not_configured") return "not_configured";
  if (reason === "template_unavailable" || reason === "template_invalid") {
    return "text_missing";
  }
  return "send_failed";
}

/** Records the outcome on the review; one reload on a conflict. Never throws. */
async function record(
  bookingId: string,
  repositories: Repositories,
  at: string,
  invitation: ReviewDocument["invitation"],
): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const found = await repositories.reviews.getByBooking(bookingId);
    if (!found.ok || found.value === null) return;
    const review = found.value;
    if (review.status !== "invited") return;
    const written = await repositories.reviews.put(
      { ...review, invitation, updatedAt: at, version: review.version + 1 },
      review.version,
    );
    if (written.ok || written.error.code !== "conflict") return;
  }
}

/**
 * Emails the link of a stored `invited` review and records the sent time or a
 * failure code on it. Shared by the first send and the admin resend. Never throws.
 */
export async function emailInvitation(
  booking: BookingDocument,
  token: string,
  context: ReviewInvitationContext,
): Promise<ReviewInvitationResult> {
  const { repositories } = context;
  const bookingId = booking.id;
  const at = context.now.toISOString();
  const failed = async (
    reason: ReviewInvitationFailure,
  ): Promise<ReviewInvitationResult> => {
    try {
      await record(bookingId, repositories, at, { failureCode: reason });
    } catch {
      // The failure stays unrecorded; the admin can resend.
    }
    return { result: "failed", reason };
  };
  try {
    const studio = await repositories.studioSettings.get();
    const siteUrl =
      context.siteUrl ?? (studio.ok ? studio.value?.siteUrl : undefined);
    const gallery = await repositories.galleries.getByBooking(bookingId);
    const link =
      siteUrl === undefined
        ? undefined
        : reviewLink(token, booking.language, siteUrl);
    if (link === undefined) return failed("not_configured");
    if (!gallery.ok || gallery.value === null) return failed("send_failed");

    const petName = booking.pets[0]?.name;
    const sent = await context.email.sendEmail({
      key: "review-invitation",
      language: booking.language,
      to: booking.client.email,
      data: {
        clientName: booking.client.name,
        ...(petName !== undefined && { petName }),
        reviewLink: link,
        closesOn: formatStudioDate(gallery.value.closesAt, booking.language),
      },
    });
    if (!sent.ok) return failed(failureOf(sent.reason));
    await record(bookingId, repositories, at, { sentAt: at });
    return { result: "sent" };
  } catch {
    return { result: "failed", reason: "send_failed" };
  }
}

export async function sendReviewInvitation(
  bookingId: string,
  context: ReviewInvitationContext,
): Promise<ReviewInvitationResult> {
  const { repositories } = context;
  try {
    const found = await repositories.bookings.get(bookingId);
    if (!found.ok || found.value === null) {
      return { result: "failed", reason: "send_failed" };
    }
    const booking = found.value;
    if (booking.status !== "delivered") return { result: "skipped" };

    const existing = await repositories.reviews.getByBooking(bookingId);
    if (!existing.ok) return { result: "failed", reason: "send_failed" };
    if (existing.value !== null) return { result: "skipped" };

    const created = newInvitedReview(
      booking,
      booking.language,
      "",
      context.now,
    );
    if (!created.ok) return { result: "skipped" };
    const { token, hash } = newReviewToken();
    const stored = await repositories.reviews.put(
      { ...created.value, invitationTokenHash: hash },
      null,
    );
    if (!stored.ok) {
      return stored.error.code === "conflict"
        ? { result: "skipped" }
        : { result: "failed", reason: "send_failed" };
    }

    return await emailInvitation(booking, token, context);
  } catch {
    return { result: "failed", reason: "send_failed" };
  }
}
