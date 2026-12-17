import {
  bookingFilter,
  DEFAULT_PRICING_SETTINGS,
  DEFAULT_BOOKING_FILTER,
  isOverdue,
  releaseChoiceInForce,
  requiredSigners,
  signedCopyBlobName,
  type BookingDocument,
  type BookingFilter,
  type PartnerSharing,
  type PaymentDocument,
  type ReleaseChangeDocument,
  type ReleaseChoice,
  type ReleaseDocument,
  type SignatureRequestDocument,
  type SignerRole,
} from "@wcs/core";
import {
  lifecycleSummaryOf,
  type GalleryLifecycleSummary,
} from "../gallery/lifecycle-admin.js";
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
  /** The first preferred date and band, or the held holiday slot (F-16 AC-002). */
  readonly firstChoice?: FirstChoice;
  /** How many more preferred dates follow the first ("+1"); absent when none. */
  readonly moreChoices?: number;
  /** For a booking awaiting the deposit: the deadline, and whether it has passed. */
  readonly depositDeadline?: string;
  readonly overdue: boolean;
  /** F-21 AC-047: the gallery's dates and status; absent without a published gallery. */
  readonly gallery?: GalleryLifecycleSummary;
}

export type FirstChoice =
  | { readonly kind: "preferred"; readonly date: string; readonly band: string }
  | {
      readonly kind: "holiday";
      readonly date: string;
      readonly startTime: string;
    };

/** The buttons of the detail (F-16 AC-004). */
export type BookingAction =
  "approve" | "decline" | "resendPayLink" | "cancelByClient" | "cancelByStudio";

export interface BookingActionView {
  readonly action: BookingAction;
  readonly enabled: boolean;
  /** Why a shown button is disabled: only approve, without the client's release. */
  readonly disabledReason?: "client_release_missing";
}

export interface PaymentView {
  readonly id: string;
  readonly kind: PaymentDocument["kind"];
  readonly amountCents: number;
  readonly status: PaymentDocument["status"];
  readonly at: string;
  /** A short Stripe reference (`pi_…4f2a`): the last 4 characters only, never the whole id. */
  readonly reference?: string;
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
    readonly holidaySlot?: FirstChoice & { readonly kind: "holiday" };
    readonly agreedTime?: string;
    readonly depositDeadline?: string;
    readonly overdue: boolean;
    readonly terms: BookingDocument["terms"];
    readonly referral?: {
      readonly code?: string;
      readonly discountPercent: number;
    };
  };
  readonly payments: readonly PaymentView[];
  readonly actions: readonly BookingActionView[];
  readonly signers: readonly SignerView[];
  readonly releaseSummary: string;
  /** A short-lived link to the signed copy of the client's release (AC-032). */
  readonly copyLinks: Readonly<Record<string, string>>;
  /** Hours the client has to pay after an approval (the approve panel's deadline note, F-16 AC-007). */
  readonly depositWaitHours: number;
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

/** The payment intent (deposit) or refund id cut to its prefix and last 4 characters. */
function shortReference(payment: PaymentDocument): string | undefined {
  const id =
    payment.kind === "refund"
      ? payment.stripeRefundId
      : payment.stripePaymentIntentId;
  if (id === undefined || id.length < 8) return undefined;
  const prefix = /^[a-z]+_/.exec(id)?.[0] ?? "";
  return `${prefix}…${id.slice(-4)}`;
}

const ACTIONS: Partial<Record<BookingDocument["status"], BookingAction[]>> = {
  requested: ["approve", "decline"],
  awaiting_deposit: ["resendPayLink", "decline"],
  confirmed: ["cancelByClient", "cancelByStudio"],
};

/** Only the actions the state allows; approve is shown disabled without the client's release. */
function actionsFor(
  status: BookingDocument["status"],
  clientSigned: boolean,
): BookingActionView[] {
  return (ACTIONS[status] ?? []).map((action) =>
    action === "approve" && !clientSigned
      ? { action, enabled: false, disabledReason: "client_release_missing" }
      : { action, enabled: true },
  );
}

type HolidayDates = ReadonlyMap<string, string>;

async function holidayDates(
  repositories: Repositories,
): Promise<HolidayDates | null> {
  const dates = await repositories.holidayDates.list();
  if (!dates.ok) return null;
  return new Map(dates.value.map((d) => [d.id, d.date]));
}

function holidayChoice(
  booking: BookingDocument,
  dates: HolidayDates,
): (FirstChoice & { readonly kind: "holiday" }) | undefined {
  const slot = booking.holidaySlot;
  if (slot === undefined) return undefined;
  return {
    kind: "holiday",
    date: dates.get(slot.holidayDateId) ?? "",
    startTime: slot.startTime,
  };
}

function firstChoice(
  booking: BookingDocument,
  dates: HolidayDates,
): FirstChoice | undefined {
  const held = holidayChoice(booking, dates);
  if (held !== undefined) return held;
  const first = booking.preferredChoices?.[0];
  return first === undefined
    ? undefined
    : { kind: "preferred", date: first.date, band: first.band };
}

const overdueAt = (booking: BookingDocument, now: Date) =>
  isOverdue(
    {
      status: booking.status,
      ...(booking.depositDeadline !== undefined && {
        depositDeadline: new Date(booking.depositDeadline),
      }),
    },
    now,
  );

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

export interface BookingListOptions {
  /** Defaults to requested and awaiting deposit first (F-16 AC-001). */
  readonly filter?: BookingFilter;
  /** The time the overdue mark is judged at; defaults to the current time. */
  readonly now?: Date;
}

/**
 * The booking requests of a filter: requested and awaiting deposit first, each
 * group newest first, each with its release summary, deposit deadline and
 * overdue mark.
 */
export async function listBookingRequests(
  context: AdminReleaseContext,
  options: BookingListOptions = {},
): Promise<AdminReleaseResult<readonly BookingRequestRow[]>> {
  const { repositories } = context;
  const { filter = DEFAULT_BOOKING_FILTER, now = new Date() } = options;
  try {
    const [bookings, names, dates, galleries] = await Promise.all([
      repositories.bookings.list(),
      serviceNames(repositories),
      holidayDates(repositories),
      repositories.galleries.list(),
    ]);
    if (!bookings.ok || names === null || dates === null || !galleries.ok) {
      return unavailable;
    }
    const galleryOf = new Map(galleries.value.map((g) => [g.bookingId, g]));
    const lists = await Promise.all(
      bookings.value.map((b) => repositories.releases.listByBooking(b.id)),
    );
    const entries: {
      readonly status: BookingDocument["status"];
      readonly createdAt: Date;
      readonly depositDeadline?: Date;
      readonly row: BookingRequestRow;
    }[] = [];
    for (const [index, booking] of bookings.value.entries()) {
      const releases = lists[index];
      if (releases === undefined || !releases.ok) return unavailable;
      const signers = requiredSigners(booking).map((s) =>
        signerView(booking, s, releases.value),
      );
      const signedCount = signers.filter((s) => s.signed).length;
      const choice = firstChoice(booking, dates);
      const more = Math.max((booking.preferredChoices?.length ?? 0) - 1, 0);
      const awaiting = booking.status === "awaiting_deposit";
      const gallery = galleryOf.get(booking.id);
      entries.push({
        status: booking.status,
        createdAt: new Date(booking.createdAt),
        ...(booking.depositDeadline !== undefined && {
          depositDeadline: new Date(booking.depositDeadline),
        }),
        row: {
          id: booking.id,
          createdAt: booking.createdAt,
          clientName: booking.client.name,
          serviceName: names.get(booking.serviceId)?.en ?? "",
          status: booking.status,
          signedCount,
          requiredCount: signers.length,
          releaseSummary: summary(signedCount, signers.length),
          ...(choice !== undefined && { firstChoice: choice }),
          ...(choice?.kind === "preferred" &&
            more > 0 && { moreChoices: more }),
          ...(awaiting &&
            booking.depositDeadline !== undefined && {
              depositDeadline: booking.depositDeadline,
            }),
          overdue: overdueAt(booking, now),
          ...(gallery !== undefined && {
            gallery: lifecycleSummaryOf(gallery, booking),
          }),
        },
      });
    }
    const ordered = [...entries].sort((a, b) =>
      a.row.id.localeCompare(b.row.id),
    );
    return {
      ok: true,
      value: bookingFilter(ordered, filter).map((entry) => entry.row),
    };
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
    const [releases, requests, names, dates, payments, referrer, pricing] =
      await Promise.all([
        repositories.releases.listByBooking(booking.id),
        repositories.signatureRequests.listByBooking(booking.id),
        serviceNames(repositories),
        holidayDates(repositories),
        repositories.payments.listByBooking(booking.id),
        booking.referral === undefined
          ? Promise.resolve(null)
          : repositories.referrers.get(booking.referral.referrerId),
        repositories.pricingSettings.get(),
      ]);
    if (
      !releases.ok ||
      !requests.ok ||
      names === null ||
      dates === null ||
      !payments.ok ||
      !pricing.ok ||
      (referrer !== null && !referrer.ok)
    ) {
      return unavailable;
    }
    const held = holidayChoice(booking, dates);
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
          ...(held !== undefined && { holidaySlot: held }),
          ...(booking.agreedTime !== undefined && {
            agreedTime: booking.agreedTime,
          }),
          ...(booking.depositDeadline !== undefined && {
            depositDeadline: booking.depositDeadline,
          }),
          overdue: overdueAt(booking, now),
          terms: booking.terms,
          ...(booking.referral !== undefined && {
            referral: {
              ...(referrer?.ok === true &&
                referrer.value !== null && { code: referrer.value.code }),
              discountPercent: booking.referral.discountPercent,
            },
          }),
        },
        payments: payments.value.map((p) => {
          const reference = shortReference(p);
          return {
            id: p.id,
            kind: p.kind,
            amountCents: p.amountCents,
            status: p.status,
            at: p.at,
            ...(reference !== undefined && { reference }),
          };
        }),
        actions: actionsFor(booking.status, signers[0]?.signed ?? false),
        signers,
        releaseSummary: summary(signedCount, signers.length),
        copyLinks,
        depositWaitHours:
          pricing.value?.depositWaitHours ??
          DEFAULT_PRICING_SETTINGS.depositWaitHours,
      },
    };
  } catch {
    return unavailable;
  }
}
