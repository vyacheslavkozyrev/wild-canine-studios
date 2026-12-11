import {
  releaseChoiceInForce,
  requiredSigners,
  signedCopyBlobName,
  type BookingDocument,
  type PartnerSharing,
  type ReleaseChangeDocument,
  type ReleaseChoice,
  type ReleaseDocument,
  type SignatureRequestDocument,
  type SignerRole,
} from "@wcs/core";
import type { AgreementStore } from "./agreement-store.js";
import type { Repositories } from "../repositories/types.js";

// The admin's read functions for the releases of a booking (F-15 AC-029 to
// AC-032). The route that calls them admits only the signed-in admin. Nothing
// here logs; an error carries only a code.

export type AdminReleaseError = "not_found" | "unavailable";

export type AdminReleaseResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: AdminReleaseError };

export interface AdminReleaseContext {
  readonly repositories: Repositories;
}

export interface BookingRequestRow {
  readonly id: string;
  readonly createdAt: string;
  readonly clientName: string;
  readonly serviceName: string;
  readonly status: BookingDocument["status"];
  readonly signedCount: number;
  readonly requiredCount: number;
  /** The summary as shown, for example "1 of 3 signed". */
  readonly releaseSummary: string;
}

export interface SignerView {
  readonly role: SignerRole;
  /** The place in the request's other adults; absent for the client. */
  readonly adultIndex?: number;
  readonly name: string;
  readonly email: string;
  readonly signed: boolean;
  /**
   * For an adult who has not signed: when the pending request's link was last
   * made (the first send, or the latest resend); absent when no request is
   * stored.
   */
  readonly linkSentAt?: string;
  /** Present for a signed release. */
  readonly release?: {
    readonly id: string;
    readonly signedAt: string;
    readonly signedChoice: ReleaseChoice;
    readonly signedPartnerSharing: PartnerSharing;
    /** The latest recorded change, else the signed choice. */
    readonly choice: ReleaseChoice;
    readonly partnerSharing: PartnerSharing;
    readonly releaseTextVersion: string;
    readonly rulesTextVersion: string;
    readonly copySent: boolean;
    readonly copySentAt?: string;
    readonly changes: readonly ReleaseChangeDocument[];
  };
}

export interface BookingDetail {
  readonly booking: {
    readonly id: string;
    readonly createdAt: string;
    readonly status: BookingDocument["status"];
    readonly language: BookingDocument["language"];
    readonly serviceName: string;
    readonly client: BookingDocument["client"];
    readonly pets: BookingDocument["pets"];
    readonly childrenFirstNames: readonly string[];
    readonly location: string;
    readonly concerns?: string;
    readonly notes?: string;
    readonly preferredChoices: NonNullable<BookingDocument["preferredChoices"]>;
  };
  readonly signers: readonly SignerView[];
  readonly releaseSummary: string;
  /** A short-lived link to the signed copy of the client's release (AC-032). */
  readonly copyLinks: Readonly<Record<string, string>>;
}

const unavailable = { ok: false, error: "unavailable" } as const;

const sameEmail = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

const summary = (signed: number, required: number) =>
  `${signed} of ${required} signed`;

function signerView(
  booking: BookingDocument,
  signer: ReturnType<typeof requiredSigners>[number],
  releases: readonly ReleaseDocument[],
  requests: readonly SignatureRequestDocument[] = [],
): SignerView {
  const adult =
    signer.role === "other_adult"
      ? booking.otherAdults[signer.adultIndex]
      : undefined;
  const person = adult ?? booking.client;
  const found = releases.find((r) =>
    adult !== undefined
      ? r.signer.role === "other_adult" &&
        sameEmail(r.signer.email, adult.email)
      : r.signer.role === signer.role,
  );
  const base = {
    role: signer.role,
    ...(signer.role === "other_adult" && { adultIndex: signer.adultIndex }),
    name: person.name,
    email: person.email,
  };
  if (found === undefined) {
    const pending =
      adult === undefined
        ? undefined
        : requests.find(
            (r) =>
              r.status === "pending" && sameEmail(r.adult.email, adult.email),
          );
    return {
      ...base,
      signed: false,
      ...(pending !== undefined && { linkSentAt: pending.updatedAt }),
    };
  }
  const inForce = releaseChoiceInForce(found);
  return {
    ...base,
    signed: true,
    release: {
      id: found.id,
      signedAt: found.signedAt,
      signedChoice: found.choice,
      signedPartnerSharing: found.partnerSharing,
      choice: inForce.choice,
      partnerSharing: inForce.partnerSharing,
      releaseTextVersion: found.textVersion,
      rulesTextVersion: found.rulesTextVersion,
      copySent: found.copySentAt !== undefined,
      ...(found.copySentAt !== undefined && { copySentAt: found.copySentAt }),
      changes: found.changes,
    },
  };
}

async function serviceNames(
  repositories: Repositories,
): Promise<ReadonlyMap<
  string,
  { readonly en: string; readonly es: string }
> | null> {
  const services = await repositories.services.list();
  if (!services.ok) return null;
  return new Map(services.value.map((s) => [s.id, s.name]));
}

/** The booking requests, newest first, each with its release summary. */
export async function listBookingRequests(
  context: AdminReleaseContext,
): Promise<AdminReleaseResult<readonly BookingRequestRow[]>> {
  const { repositories } = context;
  try {
    const [bookings, names] = await Promise.all([
      repositories.bookings.list(),
      serviceNames(repositories),
    ]);
    if (!bookings.ok || names === null) return unavailable;
    const lists = await Promise.all(
      bookings.value.map((b) => repositories.releases.listByBooking(b.id)),
    );
    const rows: BookingRequestRow[] = [];
    for (const [index, booking] of bookings.value.entries()) {
      const releases = lists[index];
      if (releases === undefined || !releases.ok) return unavailable;
      const signers = requiredSigners(booking).map((s) =>
        signerView(booking, s, releases.value),
      );
      const signedCount = signers.filter((s) => s.signed).length;
      rows.push({
        id: booking.id,
        createdAt: booking.createdAt,
        clientName: booking.client.name,
        serviceName: names.get(booking.serviceId)?.en ?? "",
        status: booking.status,
        signedCount,
        requiredCount: signers.length,
        releaseSummary: summary(signedCount, signers.length),
      });
    }
    rows.sort(
      (a, b) =>
        Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
        a.id.localeCompare(b.id),
    );
    return { ok: true, value: rows };
  } catch {
    return unavailable;
  }
}

/**
 * One request with each required signer, the choice in force, the history of
 * changes and, for a signed release, a short-lived link to its copy. An
 * unknown id is `not_found`.
 */
export async function bookingDetail(
  id: string,
  context: AdminReleaseContext & {
    readonly store: Pick<AgreementStore, "downloadUrl">;
    readonly now: Date;
  },
): Promise<AdminReleaseResult<BookingDetail>> {
  const { repositories, store, now } = context;
  try {
    const found = await repositories.bookings.get(id);
    if (!found.ok) return unavailable;
    const booking = found.value;
    if (booking === null) return { ok: false, error: "not_found" };
    const [releases, requests, names] = await Promise.all([
      repositories.releases.listByBooking(booking.id),
      repositories.signatureRequests.listByBooking(booking.id),
      serviceNames(repositories),
    ]);
    if (!releases.ok || !requests.ok || names === null) return unavailable;
    const signers = requiredSigners(booking).map((s) =>
      signerView(booking, s, releases.value, requests.value),
    );
    const copyLinks: Record<string, string> = {};
    for (const signer of signers) {
      if (signer.release === undefined) continue;
      const link = await store.downloadUrl(
        signedCopyBlobName(signer.release.id),
        now,
      );
      if (link.ok) copyLinks[signer.release.id] = link.value;
    }
    const signedCount = signers.filter((s) => s.signed).length;
    return {
      ok: true,
      value: {
        booking: {
          id: booking.id,
          createdAt: booking.createdAt,
          status: booking.status,
          language: booking.language,
          serviceName: names.get(booking.serviceId)?.en ?? "",
          client: booking.client,
          pets: booking.pets,
          childrenFirstNames: booking.childrenFirstNames,
          location: booking.location,
          ...(booking.concerns !== undefined && { concerns: booking.concerns }),
          ...(booking.notes !== undefined && { notes: booking.notes }),
          preferredChoices: booking.preferredChoices ?? [],
        },
        signers,
        releaseSummary: summary(signedCount, signers.length),
        copyLinks,
      },
    };
  } catch {
    return unavailable;
  }
}
