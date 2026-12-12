import {
  changeBooking,
  validateApproval,
  type BookingDocument,
  type DomainError,
  type HolidayDateDocument,
} from "@wcs/core";
import type { EmailService } from "../email/send.js";
import type { Repositories } from "../repositories/types.js";
import { newSigningToken } from "../release/token.js";
import { bookingEntity, releaseEntity } from "./booking-entity.js";

// The photographer approves a request (F-16 AC-006 to AC-011). The route that
// calls it admits only the signed-in admin. The new state, the agreed time, the
// deadline and the hash of the pay token are stored in one conditional write,
// then the email goes out. Nothing here logs and no error carries a value: the
// link holds a secret token and the booking holds a person's data.

export type ApproveError =
  | DomainError
  | { readonly code: "not_found" }
  | { readonly code: "unavailable" }
  /**
   * The approval is stored and the pay token is live, but the email did not go
   * out: the photographer resends the link (F-16 AC-011).
   */
  | { readonly code: "email_not_sent" };

export type ApproveResult =
  | { readonly ok: true; readonly value: BookingDocument }
  | { readonly ok: false; readonly error: ApproveError };

export interface ApproveContext {
  readonly repositories: Repositories;
  readonly email: Pick<EmailService, "sendEmail">;
  readonly now: Date;
  /**
   * The origin the pay link starts with: `SITE_URL`, which differs per
   * environment. Without it the studio settings' site URL is used.
   */
  readonly siteUrl?: string | undefined;
}

const LOCALES = { en: "en-US", es: "es-US" } as const;
const ZONE = "America/Chicago";

/**
 * The page the client opens to pay; the Spanish site has its own path (D1).
 * `siteUrl` is the studio settings' site URL, the source of every email link
 * (F-14, F-15). The Stripe return URLs use `SITE_URL` instead (decision 43);
 * both name the one public origin.
 */
export function payLink(
  siteUrl: string,
  language: "en" | "es",
  token: string,
): string {
  const base = siteUrl.replace(/\/+$/, "");
  return `${base}${language === "es" ? "/es" : ""}/pay/${token}`;
}

/** A date and time in the studio's zone, in the booking's language. */
export function formatStudioTime(
  instant: string,
  language: "en" | "es",
): string {
  return new Intl.DateTimeFormat(LOCALES[language], {
    weekday: "long",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: ZONE,
    timeZoneName: "short",
  }).format(new Date(instant));
}

/** Whole cents written as dollars, for an email. */
export function formatDollars(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/**
 * Sends `booking-approved` with the pay link of `token` for a booking that
 * holds its agreed time and deadline (the approval and the resend, AC-014).
 */
export async function sendPayLink(
  document: BookingDocument,
  token: string,
  siteUrl: string,
  email: Pick<EmailService, "sendEmail">,
) {
  const { language, agreedTime, depositDeadline } = document;
  const petName = document.pets[0]?.name;
  return email.sendEmail({
    key: "booking-approved",
    language,
    to: document.client.email,
    data: {
      clientName: document.client.name,
      ...(petName !== undefined && { petName }),
      serviceName: document.terms.name[language],
      sessionDate: formatStudioTime(agreedTime ?? "", language),
      depositAmount: formatDollars(document.terms.depositCents),
      paymentDeadline: formatStudioTime(depositDeadline ?? "", language),
      paymentLink: payLink(siteUrl, language, token),
    },
  });
}

const fail = (code: "not_found" | "unavailable" | "email_not_sent") =>
  ({ ok: false, error: { code } }) as const;

/**
 * Approves a requested booking at `context.now`. `input` holds the agreed time
 * of a Gotcha Day or Standard booking (a holiday booking's time is its slot's).
 * A second approval at once is refused by the conditional write, so one token
 * is stored and one email sent. Never throws.
 */
export async function approveBooking(
  id: string,
  input: unknown,
  context: ApproveContext,
): Promise<ApproveResult> {
  const { repositories, now } = context;
  try {
    const found = await repositories.bookings.get(id);
    if (!found.ok) return fail("unavailable");
    const document = found.value;
    if (document === null) return fail("not_found");
    const approval = validateApproval(
      input,
      document.holidaySlot !== undefined,
      now,
    );
    if (!approval.ok) return approval;

    const [releases, settings, studio] = await Promise.all([
      repositories.releases.listByBooking(id),
      repositories.pricingSettings.get(),
      repositories.studioSettings.get(),
    ]);
    const siteUrl =
      context.siteUrl ?? (studio.ok ? studio.value?.siteUrl : undefined);
    if (!releases.ok || !settings.ok || settings.value === null) {
      return fail("unavailable");
    }
    if (siteUrl === undefined) return fail("unavailable");

    let holidayDate: HolidayDateDocument | undefined;
    if (document.holidaySlot !== undefined) {
      const date = await repositories.holidayDates.get(
        document.holidaySlot.holidayDateId,
      );
      if (!date.ok) return fail("unavailable");
      holidayDate = date.value ?? undefined;
    }

    const changed = changeBooking({
      booking: bookingEntity(document),
      event: "approve",
      actor: "photographer",
      now,
      settings: settings.value,
      releases: releases.value.map(releaseEntity),
      ...(approval.value.agreedTime !== undefined && {
        agreedTime: approval.value.agreedTime,
      }),
      ...(holidayDate !== undefined && { holidayDate }),
    });
    if (!changed.ok) return changed;
    const { booking } = changed.value;
    if (booking.agreedTime === undefined) return fail("unavailable");
    if (booking.depositDeadline === undefined) return fail("unavailable");

    const { token, hash } = newSigningToken();
    const agreedTime = booking.agreedTime.toISOString();
    const depositDeadline = booking.depositDeadline.toISOString();
    const approved: BookingDocument = {
      ...document,
      status: booking.status,
      agreedTime,
      depositDeadline,
      payTokenHash: hash,
      updatedAt: now.toISOString(),
    };
    const stored = await repositories.bookings.putIfStatus(
      approved,
      document.status,
    );
    if (!stored.ok) {
      return stored.error.code === "conflict"
        ? { ok: false, error: { code: "transition_not_allowed" } }
        : fail("unavailable");
    }

    const sent = await sendPayLink(approved, token, siteUrl, context.email);
    return sent.ok ? { ok: true, value: approved } : fail("email_not_sent");
  } catch {
    return fail("unavailable");
  }
}
