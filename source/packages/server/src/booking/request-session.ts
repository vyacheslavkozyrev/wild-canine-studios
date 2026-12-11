import { randomUUID } from "node:crypto";
import {
  buildRequestedBooking,
  err,
  holdSlot,
  requestFingerprint,
  resolveReferralCode,
  setSlotStatus,
  validateSessionRequest,
  type BookingDocument,
  type DomainError,
  type HolidayDateDocument,
  type ReleaseChoice,
} from "@wcs/core";
import type { Revalidate } from "../content/change.js";
import { HOLIDAY_TAG } from "../content/tags.js";
import type { Repositories } from "../repositories/types.js";
import type { ReleaseCopyQueue } from "../release/queue.js";
import { assertCurrentTexts } from "../release/texts.js";
import type { RequestGuard } from "./request-guard.js";
import {
  storeReleaseRecords,
  type AdultSigningLink,
} from "./request-release.js";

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
  | { readonly code: "unavailable" }
  /** The chosen holiday slot is no longer free (F-14 AC-009, AC-031). */
  | { readonly code: "slot_taken" }
  /** The rules or release text shown is no longer the published one (F-15 AC-004). */
  | { readonly code: "text_changed" };

export type RequestSessionResult =
  | { readonly ok: true; readonly value: SessionReceipt }
  | { readonly ok: false; readonly error: RequestSessionError };

export interface RequestSessionContext {
  readonly repositories: Repositories;
  readonly guard: RequestGuard<SessionReceipt>;
  /** Receives the id of each stored release for its signed copy (F-15 AC-024). */
  readonly queue: ReleaseCopyQueue;
  /** The visitor's address, used only for the rate limit. */
  readonly address: string;
  readonly now: Date;
  readonly newId?: () => string;
  /** Refreshes the holiday pages after a slot is held or freed (AC-032). */
  readonly revalidate?: Revalidate;
  /**
   * Called once after the booking, its release and its signature requests are
   * stored (F-14 AC-025, AC-026); `adults` carries the signing links to send.
   * A throw or rejection is swallowed and never changes the result.
   */
  readonly onStored?: (
    booking: BookingDocument,
    adults: readonly AdultSigningLink[],
    choice: ReleaseChoice,
  ) => void | Promise<void>;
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

  const duplicate = guard.findDuplicate(requestFingerprint(request.value));
  if (duplicate) return { ok: true, value: duplicate };

  try {
    const current = await assertCurrentTexts(repositories, {
      rules: request.value.rulesTextVersion,
      release: request.value.release.releaseTextVersion,
    });
    if (!current.ok) return current;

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

    const slot = built.value.holidaySlot;
    let hold: HeldSlot | undefined;
    if (slot) {
      const held = await holdRequestedSlot(slot, context);
      if (!held.ok) return held;
      hold = held.value;
    }

    let stored;
    try {
      stored = await repositories.bookings.put(built.value);
    } catch {
      stored = undefined;
    }
    const records = stored?.ok
      ? await storeReleaseRecords(
          request.value,
          built.value,
          repositories,
          context.queue,
          now,
          newId,
        )
      : undefined;
    if (!stored?.ok || !records?.ok) {
      // A booking that cannot be removed keeps its slot: freeing it would let
      // a second request take the slot of a record that is still stored.
      const removed = stored?.ok
        ? await removeBooking(repositories, built.value.id)
        : true;
      if (hold && removed) await freeHeldSlot(hold, context);
      return unavailable;
    }
    const receipt = { bookingId: built.value.id };
    guard.rememberReceipt(built.value.fingerprint, receipt);
    try {
      await context.onStored?.(
        built.value,
        records.adults,
        request.value.release.choice,
      );
    } catch {
      // The request is stored; a failed follow-up never reaches the visitor.
    }
    return { ok: true, value: receipt };
  } catch {
    return unavailable;
  }
}

/** Deletes a rolled-back booking; `false` when it may still be stored. */
async function removeBooking(
  repositories: Repositories,
  id: string,
): Promise<boolean> {
  try {
    return (await repositories.bookings.delete(id)).ok;
  } catch {
    return false;
  }
}

interface HeldSlot {
  readonly holidayDateId: string;
  readonly startTime: string;
}

type HoldResult =
  | { readonly ok: true; readonly value: HeldSlot }
  | { readonly ok: false; readonly error: RequestSessionError };

/** Refreshes the holiday pages; a failure here never fails the request. */
async function refreshHolidays(context: RequestSessionContext): Promise<void> {
  try {
    await context.revalidate?.([HOLIDAY_TAG]);
  } catch {
    // The pages refresh on their own schedule; the slot change stands.
  }
}

/**
 * Holds the slot with a conditional write of its date (F-14 D5, AC-030,
 * AC-031): a slot that is not free, or a date another request changed first,
 * is `slot_taken`; a past, unpublished or unknown slot is refused.
 */
async function holdRequestedSlot(
  slot: NonNullable<BookingDocument["holidaySlot"]>,
  context: RequestSessionContext,
): Promise<HoldResult> {
  const { holidayDates } = context.repositories;
  const found = await holidayDates.get(slot.holidayDateId);
  if (!found.ok) return { ok: false, error: { code: "unavailable" } };
  if (found.value === null) return err("not_found", ["holidaySlot"]);
  const date: HolidayDateDocument = found.value;
  const held = holdSlot(date, slot.startTime, context.now);
  if (!held.ok) {
    return held.error.code === "slot_not_free"
      ? { ok: false, error: { code: "slot_taken" } }
      : held;
  }
  const written = await holidayDates.putIfVersion(
    { ...date, slots: held.value.slots },
    date.version,
  );
  if (!written.ok) {
    return {
      ok: false,
      error: {
        code: written.error.code === "conflict" ? "slot_taken" : "unavailable",
      },
    };
  }
  await refreshHolidays(context);
  return { ok: true, value: slot };
}

/** Frees a slot held for a booking that was not stored (AC-033). */
async function freeHeldSlot(
  slot: HeldSlot,
  context: RequestSessionContext,
): Promise<void> {
  try {
    const { holidayDates } = context.repositories;
    const found = await holidayDates.get(slot.holidayDateId);
    if (!found.ok || found.value === null) return;
    const freed = setSlotStatus(found.value, slot.startTime, "free");
    if (!freed.ok) return;
    const written = await holidayDates.putIfVersion(
      { ...found.value, slots: freed.value.slots },
      found.value.version,
    );
    if (written.ok) await refreshHolidays(context);
  } catch {
    // The slot stays held until the request expires; nothing more to do here.
  }
}
