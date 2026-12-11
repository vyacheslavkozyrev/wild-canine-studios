import type { BookingDocument } from "./booking-documents.js";
import { studioDateOf } from "./calendar.js";
import {
  signedCopyBlobName,
  type ReleaseDocument,
  type SignatureRequestDocument,
} from "./release-documents.js";
import { signSignatureRequest, validateReleaseChoices } from "./release.js";
import { err, ok, type Result } from "./result.js";
import type { SessionRequest } from "./schemas/session-request.js";
import { validateSignature } from "./schemas/signature.js";

// The records of the release (F-15 AC-011, AC-014, AC-019, AC-020). Pure: the
// time, the ids and the token hashes come in as arguments, and the text
// versions come from the published texts, never from the client.

/** The versions of the published texts in force when the signing happens. */
export interface ReleaseTexts {
  readonly rulesTextVersion: string;
  readonly releaseTextVersion: string;
}

type ClientSource = Pick<
  BookingDocument,
  "id" | "client" | "childrenFirstNames"
>;

/**
 * The client's release: parent or guardian when a child is named, else client;
 * name and email from the booking's client, the time from `now`.
 */
export function buildClientRelease(
  request: Pick<SessionRequest, "release" | "rulesAccepted">,
  booking: ClientSource,
  texts: ReleaseTexts,
  now: Date,
  id: string,
): ReleaseDocument {
  const at = now.toISOString();
  return {
    id,
    type: "release",
    bookingId: booking.id,
    signer: {
      name: booking.client.name,
      email: booking.client.email,
      role:
        booking.childrenFirstNames.length > 0 ? "parent_or_guardian" : "client",
    },
    choice: request.release.choice,
    partnerSharing: request.release.partnerSharing,
    rulesAccepted: request.rulesAccepted,
    signedAt: at,
    textVersion: texts.releaseTextVersion,
    rulesTextVersion: texts.rulesTextVersion,
    signedCopyBlob: signedCopyBlobName(id),
    changes: [],
    updatedAt: at,
  };
}

/** One pending signature request for each other adult, in order. */
export function buildSignatureRequests(
  booking: Pick<BookingDocument, "id" | "otherAdults">,
  tokenHashes: readonly string[],
  ids: readonly string[],
  now: Date,
): Result<SignatureRequestDocument[]> {
  const count = booking.otherAdults.length;
  if (tokenHashes.length !== count || ids.length !== count) {
    return err("invalid_count");
  }
  const at = now.toISOString();
  return ok(
    booking.otherAdults.map((adult, index): SignatureRequestDocument => ({
      id: ids[index] ?? "",
      type: "signatureRequest",
      bookingId: booking.id,
      adult: { name: adult.name, email: adult.email },
      tokenHash: tokenHashes[index] ?? "",
      status: "pending",
      createdAt: at,
      updatedAt: at,
    })),
  );
}

export type SigningLinkState = "open" | "closed";

const CLOSED_STATUSES: readonly BookingDocument["status"][] = [
  "declined",
  "cancelled_by_client",
  "cancelled_by_studio",
];

/** The last session date the booking names: the agreed one, else the latest choice. */
function sessionDate(booking: BookingDocument): string | undefined {
  if (booking.agreedTime !== undefined) {
    const day = studioDateOf(new Date(booking.agreedTime));
    return day.ok ? day.value : undefined;
  }
  const dates = (booking.preferredChoices ?? []).map((choice) => choice.date);
  return dates.length > 0 ? dates.reduce((a, b) => (a > b ? a : b)) : undefined;
}

/**
 * Whether a signing link can still be used. One answer for every reason a link
 * is closed (signed, replaced, declined or cancelled booking, session date
 * passed in Chicago), so a visitor learns nothing about which.
 */
export function signingLinkState(
  booking: BookingDocument,
  request: SignatureRequestDocument,
  now: Date,
): SigningLinkState {
  if (request.status !== "pending") return "closed";
  if (request.bookingId !== booking.id) return "closed";
  if (CLOSED_STATUSES.includes(booking.status)) return "closed";
  const date = sessionDate(booking);
  const today = studioDateOf(now);
  if (!today.ok) return "closed";
  return date !== undefined && date < today.value ? "closed" : "open";
}

/** The fields of the body an adult sends from the link; no other is accepted. */
const ADULT_SIGNING_FIELDS: readonly string[] = [
  "choice",
  "partnerSharing",
  "fullName",
  "consent",
  "textVersion",
];

/** What an adult sends from the link: the choice and the signature. */
export interface AdultSigning {
  readonly release: ReleaseDocument;
  readonly request: SignatureRequestDocument;
}

/**
 * The adult's release and the request marked signed. The role is other adult;
 * name and email come from the request, the typed name is the signature. A
 * closed link stores nothing and answers `link_closed`; a field outside the
 * body's five is refused as `unknown_field` (F-15 AC-042).
 */
export function buildAdultRelease(
  signatureRequest: SignatureRequestDocument,
  input: unknown,
  booking: BookingDocument,
  texts: ReleaseTexts,
  now: Date,
  id: string,
): Result<AdultSigning> {
  if (signingLinkState(booking, signatureRequest, now) === "closed") {
    return err("link_closed");
  }
  if (typeof input === "object" && input !== null) {
    const unknown = Object.keys(input).find(
      (key) => !ADULT_SIGNING_FIELDS.includes(key),
    );
    if (unknown !== undefined) return err("unknown_field", [unknown]);
  }
  const choices = validateReleaseChoices(input);
  if (!choices.ok) return choices;
  const signature = validateSignature(input, "other_adult");
  if (!signature.ok) return signature;
  const signed = signSignatureRequest(signatureRequest, id);
  if (!signed.ok) return signed;
  const at = now.toISOString();
  return ok({
    release: {
      id,
      type: "release",
      bookingId: booking.id,
      signer: { ...signatureRequest.adult, role: "other_adult" },
      ...choices.value,
      rulesAccepted: false,
      signedAt: at,
      textVersion: texts.releaseTextVersion,
      rulesTextVersion: texts.rulesTextVersion,
      signedCopyBlob: signedCopyBlobName(id),
      changes: [],
      updatedAt: at,
    },
    request: {
      ...(signed.value as SignatureRequestDocument),
      updatedAt: at,
    },
  });
}
