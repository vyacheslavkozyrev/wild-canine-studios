import {
  signingLinkState,
  validateReleaseChange,
  type CalendarDate,
  type DomainError,
  type ReleaseDocument,
} from "@wcs/core";
import { signingLink } from "../booking/request-emails.js";
import type { EmailService } from "../email/send.js";
import type { Repositories } from "../repositories/types.js";
import type { ReleaseCopyQueue } from "./queue.js";
import { newSigningToken } from "./token.js";

// The admin's change functions for the releases of a booking (F-15 AC-033,
// AC-035 to AC-038). The routes that call them admit only the signed-in admin.
// Nothing here logs and no error carries a value: a link holds a secret token
// and a change names a person's choice.

export type AdminChangeError =
  | DomainError
  | { readonly code: "not_found" }
  /** The link cannot be resent: signed, or the booking is closed or past. */
  | { readonly code: "link_closed" }
  | { readonly code: "unavailable" }
  /**
   * The new token is stored, so the old link is already dead, but the email
   * did not go out: the admin resends to get a working link.
   */
  | { readonly code: "send_failed" };

export type AdminChangeResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: AdminChangeError };

export interface AdminChangeContext {
  readonly repositories: Repositories;
  readonly now: Date;
}

const fail = (
  code: "not_found" | "link_closed" | "unavailable" | "send_failed",
) => ({ ok: false, error: { code } }) as const;

export interface ResendLinkContext extends AdminChangeContext {
  readonly email: Pick<EmailService, "sendEmail">;
}

/**
 * Sends a new signing link to a missing adult. The request keeps its id and
 * gets a new token, so the old link stops working; a signed request, or one of
 * a declined, cancelled or past booking, is refused. Never throws.
 */
export async function resendSigningLink(
  bookingId: string,
  adultIndex: number,
  context: ResendLinkContext,
): Promise<AdminChangeResult<null>> {
  const { repositories, now } = context;
  try {
    const booking = await repositories.bookings.get(bookingId);
    if (!booking.ok) return fail("unavailable");
    const adult = booking.value?.otherAdults[adultIndex];
    if (booking.value === null || adult === undefined) return fail("not_found");
    const requests =
      await repositories.signatureRequests.listByBooking(bookingId);
    if (!requests.ok) return fail("unavailable");
    const request = requests.value.find(
      (r) => r.adult.email.toLowerCase() === adult.email.toLowerCase(),
    );
    if (request === undefined) return fail("not_found");
    if (signingLinkState(booking.value, request, now) === "closed") {
      return fail("link_closed");
    }
    const studio = await repositories.studioSettings.get();
    const siteUrl = studio.ok ? studio.value?.siteUrl : undefined;
    if (siteUrl === undefined) return fail("unavailable");

    const { token, hash } = newSigningToken();
    // Only while the stored request is still pending: an adult who signs in
    // between is not reopened by this write (F-15 AC-022).
    const stored = await repositories.signatureRequests.putIfPending({
      ...request,
      tokenHash: hash,
      updatedAt: now.toISOString(),
    });
    if (!stored.ok) {
      return fail(
        stored.error.code === "conflict" ? "link_closed" : "unavailable",
      );
    }
    const petName = booking.value.pets[0]?.name;
    const sent = await context.email.sendEmail({
      key: "release-signing-request",
      language: booking.value.language,
      to: request.adult.email,
      data: {
        adultName: request.adult.name,
        clientName: booking.value.client.name,
        ...(petName !== undefined && { petName }),
        signingLink: signingLink(siteUrl, booking.value.language, token),
      },
    });
    // The token is stored before the send, so a failed send leaves no live
    // link nobody received; the admin sees `send_failed` and resends.
    return sent.ok ? { ok: true, value: null } : fail("send_failed");
  } catch {
    return fail("unavailable");
  }
}

/**
 * Puts the signed copy of a release on the queue again. A release that is not
 * stored, or is not the booking's, is `not_found`; one whose copy was already sent answers ok without a
 * second send. Never throws.
 */
export async function resendCopy(
  bookingId: string,
  releaseId: string,
  context: {
    readonly repositories: Repositories;
    readonly queue: ReleaseCopyQueue;
  },
): Promise<AdminChangeResult<null>> {
  try {
    const release = await context.repositories.releases.get(releaseId);
    if (!release.ok) return fail("unavailable");
    if (release.value === null || release.value.bookingId !== bookingId) {
      return fail("not_found");
    }
    if (release.value.copySentAt !== undefined)
      return { ok: true, value: null };
    const queued = await context.queue.enqueue(releaseId);
    return queued.ok ? { ok: true, value: null } : fail("unavailable");
  } catch {
    return fail("unavailable");
  }
}

/**
 * Records a change received in writing on a release of the booking (another
 * booking's release is `not_found`). `core` validates it (the date is today
 * or earlier and not before the signing) and appends it to the history; the
 * signed release, its text version and its PDF are never edited. Never throws.
 */
export async function recordReleaseChange(
  bookingId: string,
  releaseId: string,
  input: unknown,
  today: CalendarDate,
  context: AdminChangeContext,
): Promise<AdminChangeResult<ReleaseDocument>> {
  const { repositories, now } = context;
  try {
    const found = await repositories.releases.get(releaseId);
    if (!found.ok) return fail("unavailable");
    const changed = validateReleaseChange(
      input,
      found.value?.bookingId === bookingId ? found.value : undefined,
      today,
      now.toISOString(),
    );
    if (!changed.ok) return changed;
    const stored = await repositories.releases.put(changed.value);
    return stored.ok ? { ok: true, value: stored.value } : fail("unavailable");
  } catch {
    return fail("unavailable");
  }
}
