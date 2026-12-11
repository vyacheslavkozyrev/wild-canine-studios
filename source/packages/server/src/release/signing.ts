import { randomUUID } from "node:crypto";
import {
  buildAdultRelease,
  signingLinkState,
  type BookingDocument,
  type DomainError,
  type Language,
  type PartnerSharing,
  type ReleaseChoice,
  type SignatureRequestDocument,
} from "@wcs/core";
import type { RequestGuard } from "../booking/request-guard.js";
import type { EmailService } from "../email/send.js";
import type { Repositories } from "../repositories/types.js";
import type { ReleaseCopyQueue } from "./queue.js";
import { hashSigningToken } from "./token.js";
import { releaseTexts, type ReleaseText } from "./texts.js";

// The signing page and the signing of another adult (F-15 AC-018 to AC-023).
// Nothing here logs and no error carries a value: the token is a secret and
// the input carries a name, an address and a choice (AC-041).

/** The one answer for every link that cannot be used (AC-020). */
export interface ClosedLink {
  readonly code: "closed";
}

export type SigningError =
  | ClosedLink
  | DomainError
  | { readonly code: "rate_limited" }
  | { readonly code: "unavailable" }
  /** The release text shown is no longer the published one. */
  | { readonly code: "text_changed" };

export type SigningResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: SigningError };

/** What the signing page shows (AC-018): no other data of the client. */
export interface SigningPage {
  readonly clientFirstName: string;
  readonly petName?: string;
  readonly serviceName: string;
  /** The dates the booking asked for, oldest first; none for a holiday slot. */
  readonly sessionDates: readonly string[];
  readonly language: Language;
  readonly release: ReleaseText;
}

/** What the thank-you page shows (AC-023). */
export interface SignedRelease {
  readonly language: Language;
  readonly choice: ReleaseChoice;
  readonly partnerSharing: PartnerSharing;
}

export interface SigningReadContext {
  readonly repositories: Repositories;
  /** The guard of the booking form (AC-021). */
  readonly guard: Pick<RequestGuard<unknown>, "checkRequest">;
  readonly address: string;
  readonly now: Date;
}

export interface SigningContext extends SigningReadContext {
  readonly queue: ReleaseCopyQueue;
  readonly email: Pick<EmailService, "sendEmail">;
  readonly newId?: () => string;
}

const closed: SigningResult<never> = { ok: false, error: { code: "closed" } };
const unavailable: SigningResult<never> = {
  ok: false,
  error: { code: "unavailable" },
};

interface OpenLink {
  readonly request: SignatureRequestDocument;
  readonly booking: BookingDocument;
}

/** The request and booking of an open link, or the one closed answer. */
async function openLink(
  token: string,
  context: SigningReadContext,
): Promise<SigningResult<OpenLink>> {
  const { repositories, now } = context;
  if (typeof token !== "string" || token === "") return closed;
  const found = await repositories.signatureRequests.getByTokenHash(
    hashSigningToken(token),
  );
  if (!found.ok) return unavailable;
  if (found.value === null) return closed;
  const booking = await repositories.bookings.get(found.value.bookingId);
  if (!booking.ok) return unavailable;
  if (booking.value === null) return closed;
  if (signingLinkState(booking.value, found.value, now) === "closed") {
    return closed;
  }
  return { ok: true, value: { request: found.value, booking: booking.value } };
}

/**
 * Reads the signing page for a token. An unknown, signed, replaced, declined,
 * cancelled or past link is the same `closed` answer. Never throws.
 */
export async function readSigningPage(
  token: string,
  context: SigningReadContext,
): Promise<SigningResult<SigningPage>> {
  try {
    const allowed = context.guard.checkRequest(context.address);
    if (!allowed.ok) return { ok: false, error: { code: allowed.error } };
    const link = await openLink(token, context);
    if (!link.ok) return link;
    const { booking } = link.value;
    const [texts, service] = await Promise.all([
      releaseTexts(context.repositories, booking.language),
      context.repositories.services.get(booking.serviceId),
    ]);
    if (!texts.ok || !service.ok || service.value === null) return unavailable;
    const petName = booking.pets[0]?.name;
    return {
      ok: true,
      value: {
        clientFirstName: booking.client.name.trim().split(/\s+/)[0] ?? "",
        ...(petName !== undefined && { petName }),
        serviceName: service.value.name[booking.language],
        sessionDates: [
          ...new Set((booking.preferredChoices ?? []).map((c) => c.date)),
        ].sort(),
        language: booking.language,
        release: texts.value.release,
      },
    };
  } catch {
    return unavailable;
  }
}

/**
 * Signs the release for the adult of a link: stores the release, marks the
 * request signed (only while it is pending, so two tabs store one release),
 * queues the signed copy and tells the studio. Never throws.
 */
export async function signRelease(
  token: string,
  input: unknown,
  context: SigningContext,
): Promise<SigningResult<SignedRelease>> {
  const { repositories, now } = context;
  try {
    const allowed = context.guard.checkRequest(context.address);
    if (!allowed.ok) return { ok: false, error: { code: allowed.error } };
    const link = await openLink(token, context);
    if (!link.ok) return link;
    const { request, booking } = link.value;

    const texts = await releaseTexts(repositories, booking.language);
    if (!texts.ok) return unavailable;
    const { rules, release: releaseText } = texts.value;
    const shown =
      typeof input === "object" && input !== null
        ? (input as { textVersion?: unknown }).textVersion
        : undefined;

    const built = buildAdultRelease(
      request,
      input,
      booking,
      {
        rulesTextVersion: rules.version,
        releaseTextVersion: releaseText.version,
      },
      now,
      (context.newId ?? randomUUID)(),
    );
    if (!built.ok) {
      const { code } = built.error;
      return code === "link_closed" || code === "already_signed"
        ? closed
        : built;
    }
    if (shown !== releaseText.version) {
      return { ok: false, error: { code: "text_changed" } };
    }
    const { release, request: signed } = built.value;

    const gate = await repositories.signatureRequests.putIfPending(signed);
    if (!gate.ok) {
      return gate.error.code === "conflict" ? closed : unavailable;
    }
    const stored = await repositories.releases.put(release).catch(() => null);
    if (stored === null || !stored.ok) {
      // Nothing may stay signed without its release: the link opens again.
      const reopened = await reopenLink(request, signed, release.id, context);
      if (!reopened) return unavailable;
    }

    try {
      await context.queue.enqueue(release.id);
    } catch {
      // The copy stays pending; the stored release is the record.
    }
    await notifyStudio(booking, request, context);
    return {
      ok: true,
      value: {
        language: booking.language,
        choice: release.choice,
        partnerSharing: release.partnerSharing,
      },
    };
  } catch {
    return unavailable;
  }
}

/**
 * Puts the request back to pending after a failed release write, but only
 * while the stored request is still the one this signing wrote and no release
 * exists under its id (a write that failed after it landed, or a resend that
 * replaced the request in between, must not be undone). Returns true when the
 * release exists, so the signing stands.
 */
async function reopenLink(
  pending: SignatureRequestDocument,
  signed: SignatureRequestDocument,
  releaseId: string,
  context: SigningContext,
): Promise<boolean> {
  const { repositories } = context;
  try {
    const release = await repositories.releases.get(releaseId);
    if (release.ok && release.value !== null) return true;
    const current = await repositories.signatureRequests.get(signed.id);
    if (
      current.ok &&
      current.value !== null &&
      current.value.status === "signed" &&
      current.value.releaseId === releaseId
    ) {
      await repositories.signatureRequests.put(pending);
    }
  } catch {
    // The request stays as it is; the adult is told to try again.
  }
  return false;
}

/** The studio notice names the signer, never the choice (AC-023). */
async function notifyStudio(
  booking: BookingDocument,
  request: SignatureRequestDocument,
  context: SigningContext,
): Promise<void> {
  try {
    const petName = booking.pets[0]?.name;
    await context.email.sendEmail({
      key: "release-signed-notice",
      language: "en",
      data: {
        clientName: booking.client.name,
        ...(petName !== undefined && { petName }),
        signerName: request.adult.name,
        signerRole: "other adult",
      },
    });
  } catch {
    // The release is stored; a missing notice never reaches the adult.
  }
}
