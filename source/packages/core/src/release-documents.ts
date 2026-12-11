import { z } from "zod";
import { addDays, studioDateOf, type CalendarDate } from "./calendar.js";
import type { DocumentTime } from "./content-documents.js";
import {
  documentTime,
  documentType,
  missingOr,
  text,
} from "./document-schema.js";
import type { Release, SignatureRequest } from "./entities.js";
import {
  partnerSharingSchema,
  RELEASE_CHOICES,
  validateReleaseChoices,
  type ReleaseChoices,
} from "./release.js";
import { err, ok, type Result } from "./result.js";
import { parseWith } from "./validate.js";

// The release documents of F-15 (architecture §3, decision 41): the F-04
// `Release` and `SignatureRequest` with the document's `type`, their instants
// stored as ISO text. Both live in the `bookings` container, partition
// `/type`. An error names the field in its path and a code, never the value.

/** A change received in writing; it applies to future use only. */
export interface ReleaseChangeDocument extends ReleaseChoices {
  /** The day the studio received it (Chicago), `YYYY-MM-DD`. */
  readonly receivedOn: CalendarDate;
  readonly recordedAt: DocumentTime;
}

export interface ReleaseDocument extends Omit<Release, "signedAt" | "changes"> {
  readonly type: "release";
  readonly signedAt: DocumentTime;
  /** The version of the session rules accepted with the release. */
  readonly rulesTextVersion: string;
  /** When the signed copy was emailed; absent while it is pending. */
  readonly copySentAt?: DocumentTime;
  readonly changes: readonly ReleaseChangeDocument[];
  readonly updatedAt: DocumentTime;
}

export type SignatureRequestDocument = SignatureRequest & {
  readonly type: "signatureRequest";
  readonly createdAt: DocumentTime;
  readonly updatedAt: DocumentTime;
};

/** The name of the signed copy, derived from the release id. */
export function signedCopyBlobName(releaseId: string): string {
  return `${releaseId}.pdf`;
}

const raw = z.string("required");
const day = raw.refine((value) => addDays(value, 0).ok, "invalid_date");
const person = z.object({ name: text, email: text }, "required");
const choices = {
  choice: z.enum(RELEASE_CHOICES, "release_choice_required"),
  partnerSharing: partnerSharingSchema,
};

export const releaseDocumentSchema = z.object(
  {
    id: text,
    type: documentType("release"),
    bookingId: text,
    signer: z.object(
      {
        name: text,
        email: text,
        role: z.enum(["client", "parent_or_guardian", "other_adult"]),
      },
      "required",
    ),
    ...choices,
    rulesAccepted: z.boolean({ error: missingOr("invalid_input") }),
    signedAt: documentTime,
    textVersion: text,
    rulesTextVersion: text,
    signedCopyBlob: text,
    copySentAt: documentTime.optional(),
    changes: z.array(
      z.object({ ...choices, receivedOn: day, recordedAt: documentTime }),
    ),
    updatedAt: documentTime,
  },
  "required",
);

const requestBase = {
  id: text,
  type: documentType("signatureRequest"),
  bookingId: text,
  adult: person,
  tokenHash: text,
  createdAt: documentTime,
  updatedAt: documentTime,
};

export const signatureRequestDocumentSchema = z.discriminatedUnion(
  "status",
  [
    z.object({ ...requestBase, status: z.literal("pending") }, "required"),
    z.object(
      { ...requestBase, status: z.literal("signed"), releaseId: text },
      "required",
    ),
  ],
  { error: missingOr("invalid_status") },
);

/** Checks the shape of a stored release document. */
export function validateReleaseDocument(
  input: unknown,
): Result<ReleaseDocument> {
  return parseWith(releaseDocumentSchema, input) as Result<ReleaseDocument>;
}

/** Checks the shape of a stored signature request document. */
export function validateSignatureRequestDocument(
  input: unknown,
): Result<SignatureRequestDocument> {
  return parseWith(
    signatureRequestDocumentSchema,
    input,
  ) as Result<SignatureRequestDocument>;
}

/**
 * The choice in force: that of the change with the latest received date (the
 * later record wins a tie), else the signed choice (F-15 AC-031, AC-036).
 */
export function releaseChoiceInForce(release: ReleaseDocument): ReleaseChoices {
  let latest: ReleaseChangeDocument | undefined;
  for (const change of release.changes) {
    if (latest === undefined || change.receivedOn >= latest.receivedOn) {
      latest = change;
    }
  }
  const { choice, partnerSharing } = latest ?? release;
  return { choice, partnerSharing };
}

/** What the photographer enters for a change received in writing. */
export interface ReleaseChangeInput extends ReleaseChoices {
  readonly receivedOn: CalendarDate;
}

/**
 * Checks a change and returns the release with it appended; the release is
 * never edited. `today` is the studio's date, passed in; a change dated after
 * it, before the signing day or on a missing release records nothing.
 */
export function validateReleaseChange(
  input: unknown,
  release: ReleaseDocument | undefined,
  today: CalendarDate,
  recordedAt: DocumentTime,
): Result<ReleaseDocument> {
  if (release === undefined) return err("not_found");
  const picked = validateReleaseChoices(input);
  if (!picked.ok) return picked;
  const received = parseWith(z.object({ receivedOn: day }, "required"), input);
  if (!received.ok) return received;
  const { receivedOn } = received.value;
  const signedOn = studioDateOf(new Date(release.signedAt));
  if (!signedOn.ok) return err("invalid_time", ["signedAt"]);
  if (receivedOn > today || receivedOn < signedOn.value) {
    return err("invalid_date", ["receivedOn"]);
  }
  const change: ReleaseChangeDocument = {
    ...picked.value,
    receivedOn,
    recordedAt,
  };
  return ok({
    ...release,
    changes: [...release.changes, change],
    updatedAt: recordedAt,
  });
}
