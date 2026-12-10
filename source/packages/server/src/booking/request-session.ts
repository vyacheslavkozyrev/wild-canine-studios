import { randomUUID } from "node:crypto";
import {
  buildRequestedBooking,
  err,
  requestFingerprint,
  resolveReferralCode,
  validateSessionRequest,
  type DomainError,
} from "@wcs/core";
import type { Repositories } from "../repositories/types";
import type { RequestGuard } from "./request-guard";

// The change function of a session request (F-14 AC-020, AC-022, AC-023,
// AC-027, AC-029, AC-034). Nothing here logs: a request carries client data.

/** The hidden form field a person never fills; a filled one marks a bot (AC-034). */
export const HONEYPOT_FIELD = "website";

/** What the visitor gets back: the id of the stored request. */
export interface SessionReceipt {
  readonly bookingId: string;
}

export type RequestSessionError =
  | DomainError
  | { readonly code: "rate_limited" }
  | { readonly code: "unavailable" };

export type RequestSessionResult =
  | { readonly ok: true; readonly value: SessionReceipt }
  | { readonly ok: false; readonly error: RequestSessionError };

export interface RequestSessionContext {
  readonly repositories: Repositories;
  readonly guard: RequestGuard<SessionReceipt>;
  /** The visitor's address, used only for the rate limit. */
  readonly address: string;
  readonly now: Date;
  readonly newId?: () => string;
}

const unavailable: RequestSessionResult = {
  ok: false,
  error: { code: "unavailable" },
};

/**
 * Stores a request for a service with date choices as a `requested` booking.
 * A filled honeypot gets a normal-looking receipt and nothing is stored. An
 * identical request within the duplicate window gets the earlier receipt.
 */
export async function requestSession(
  input: unknown,
  context: RequestSessionContext,
): Promise<RequestSessionResult> {
  const { repositories, guard, address, now } = context;
  const newId = context.newId ?? randomUUID;

  let fields = input;
  if (typeof input === "object" && input !== null && HONEYPOT_FIELD in input) {
    const { [HONEYPOT_FIELD]: trap, ...rest } = input as Record<
      string,
      unknown
    >;
    if (trap !== undefined && trap !== "") {
      return { ok: true, value: { bookingId: newId() } };
    }
    fields = rest;
  }

  const allowed = guard.checkRequest(address);
  if (!allowed.ok) return { ok: false, error: { code: allowed.error } };

  const request = validateSessionRequest(fields, now);
  if (!request.ok) return request;
  if (request.value.holidaySlot !== undefined) {
    // F-14 T008 adds the holiday slot path with its hold.
    return err("holiday_slot_not_allowed", ["holidaySlot"]);
  }

  const duplicate = guard.findDuplicate(requestFingerprint(request.value));
  if (duplicate) return { ok: true, value: duplicate };

  try {
    const service = await repositories.services.get(request.value.serviceId);
    const settings = await repositories.pricingSettings.get();
    const referrers = await repositories.referrers.list();
    if (!service.ok || !settings.ok || !referrers.ok) return unavailable;
    if (settings.value === null) return unavailable;

    const referral = resolveReferralCode(
      request.value.referralCode,
      referrers.value,
      settings.value,
    );
    if (!referral.ok) return referral;
    const built = buildRequestedBooking(
      request.value,
      service.value ?? undefined,
      settings.value,
      referral.value,
      now,
      newId(),
    );
    if (!built.ok) return built;

    const stored = await repositories.bookings.put(built.value);
    if (!stored.ok) return unavailable;
    const receipt = { bookingId: built.value.id };
    guard.rememberReceipt(built.value.fingerprint, receipt);
    return { ok: true, value: receipt };
  } catch {
    return unavailable;
  }
}
