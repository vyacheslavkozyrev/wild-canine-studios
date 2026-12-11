import { z } from "zod";
import type {
  Booking,
  Id,
  Instant,
  PartnerSharing,
  Release,
  ReleaseChange,
  ReleaseChoice,
  SignatureRequest,
  SignerRole,
} from "./entities.js";
import { err, ok, type Result } from "./result.js";
import { parseWith } from "./validate.js";

export const RELEASE_CHOICES = [
  "private",
  "pet_only",
  "portfolio_only",
  "full_promotion",
] as const satisfies readonly ReleaseChoice[];

export const PARTNER_NAME_MAX = 200;

const partnerName = z
  .string("partner_name_required")
  .trim()
  .min(1, "partner_name_required")
  .max(PARTNER_NAME_MAX, "invalid_text");

export const partnerSharingSchema = z.discriminatedUnion("share", [
  z.object({ share: z.literal(true), partnerName }),
  z
    .object({
      share: z.literal(false),
      partnerName: z.never("partner_name_not_allowed").optional(),
    })
    .transform((): PartnerSharing => ({ share: false })),
]);

/** The choice is never defaulted: a missing or unknown one is rejected. */
export const releaseChoicesSchema = z.object({
  choice: z.enum(RELEASE_CHOICES, "release_choice_required"),
  partnerSharing: partnerSharingSchema,
});

export interface ReleaseChoices {
  readonly choice: ReleaseChoice;
  readonly partnerSharing: PartnerSharing;
}

export function validateReleaseChoices(input: unknown): Result<ReleaseChoices> {
  return parseWith(releaseChoicesSchema, input);
}

/** A signer the booking needs; other adults by their index in the request. */
export type RequiredSigner =
  | { readonly role: Exclude<SignerRole, "other_adult"> }
  | { readonly role: "other_adult"; readonly adultIndex: number };

type SignerSource = Pick<Booking, "childrenFirstNames" | "otherAdults">;

/**
 * The client signs with the request, as parent or guardian when a child is
 * named in it; each other adult named in it signs their own release.
 */
export function requiredSigners(booking: SignerSource): RequiredSigner[] {
  const client: RequiredSigner = {
    role:
      booking.childrenFirstNames.length > 0 ? "parent_or_guardian" : "client",
  };
  const adults = booking.otherAdults.map((_, adultIndex): RequiredSigner => ({
    role: "other_adult",
    adultIndex,
  }));
  return [client, ...adults];
}

/** Marks a pending request signed by the release it produced. */
export function signSignatureRequest(
  request: SignatureRequest,
  releaseId: Id,
): Result<SignatureRequest> {
  if (request.status === "signed") return err("already_signed", ["status"]);
  return ok({ ...request, status: "signed", releaseId });
}

export type SignerStatus = RequiredSigner & { readonly signed: boolean };

export interface ReleaseStatus {
  readonly signers: readonly SignerStatus[];
  /** The client's release is needed for approval. */
  readonly clientReleasePresent: boolean;
}

const sameEmail = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** Each required signer as signed or missing, from the booking's releases. */
export function releaseStatus(
  booking: SignerSource & Pick<Booking, "id">,
  releases: readonly Release[],
): ReleaseStatus {
  const own = releases.filter((r) => r.bookingId === booking.id);
  const signers = requiredSigners(booking).map((signer): SignerStatus => {
    const adult =
      signer.role === "other_adult"
        ? booking.otherAdults[signer.adultIndex]
        : undefined;
    const signed = own.some((r) =>
      adult
        ? r.signer.role === "other_adult" &&
          sameEmail(r.signer.email, adult.email)
        : r.signer.role === signer.role,
    );
    return { ...signer, signed };
  });
  return { signers, clientReleasePresent: signers[0]?.signed ?? false };
}

/**
 * Records a change received in writing as a new record; earlier records stay
 * as they were. A change is dated on or after the last record.
 */
export function recordReleaseChange(
  release: Release,
  change: unknown,
  changedAt: Instant,
): Result<Release> {
  const choices = validateReleaseChoices(change);
  if (!choices.ok) return choices;
  const last = release.changes.at(-1)?.changedAt ?? release.signedAt;
  if (Number.isNaN(changedAt.getTime()) || changedAt < last) {
    return err("invalid_time", ["changedAt"]);
  }
  const record: ReleaseChange = { ...choices.value, changedAt };
  return ok({ ...release, changes: [...release.changes, record] });
}

/**
 * The choice in force for a use on `at`: that of the latest record made on or
 * before it. Before signing (or for an invalid date) no record exists, so
 * nothing is permitted: `null`, never a defaulted choice.
 */
export function choiceInForce(
  release: Release,
  at: Instant,
): ReleaseChoices | null {
  if (!(release.signedAt <= at)) return null;
  const latest = release.changes.findLast((c) => c.changedAt <= at);
  const { choice, partnerSharing } = latest ?? release;
  return { choice, partnerSharing };
}
