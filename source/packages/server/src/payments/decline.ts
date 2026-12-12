import {
  changeBooking,
  validateDecline,
  type BookingDocument,
} from "@wcs/core";
import type { Revalidate } from "../content/change.js";
import type { EmailService } from "../email/send.js";
import type { Repositories } from "../repositories/types.js";
import type { ApproveError } from "./approve.js";
import { bookingEntity } from "./booking-entity.js";
import { freeBookingSlot } from "./slot.js";

// The photographer declines a request or a booking that awaits its deposit
// (F-16 AC-015 to AC-018). The route that calls it admits only the admin. The
// state is stored first (conditional on the old state), then the held slot is
// freed and the email sent; a failed email never undoes the decline. Nothing
// here logs and no error carries a value.

export type DeclineError =
  | ApproveError
  /**
   * The decline is stored (and the email tried, `emailSent` says whether it
   * went out), but the held holiday slot could not be freed: the admin frees
   * it by hand. Unlike `unavailable`, nothing about the decline is in doubt.
   */
  | { readonly code: "slot_not_freed"; readonly emailSent: boolean };

export type DeclineResult =
  | { readonly ok: true; readonly value: BookingDocument }
  | { readonly ok: false; readonly error: DeclineError };

export interface DeclineContext {
  readonly repositories: Repositories;
  readonly email: Pick<EmailService, "sendEmail">;
  readonly now: Date;
  readonly revalidate?: Revalidate;
}

// F-16 AC-015 allows 1000 characters, fewer than the shared F-04 default.
const DECLINE_NOTE_MAX = 1000;

const fail = (code: "not_found" | "unavailable" | "email_not_sent") =>
  ({ ok: false, error: { code } }) as const;

/** Declines the booking at `context.now`; `input` is `{ note? }`. Never throws. */
export async function declineBooking(
  id: string,
  input: unknown,
  context: DeclineContext,
): Promise<DeclineResult> {
  const { repositories, now } = context;
  try {
    const decline = validateDecline(input, DECLINE_NOTE_MAX);
    if (!decline.ok) return decline;
    const found = await repositories.bookings.get(id);
    if (!found.ok) return fail("unavailable");
    const document = found.value;
    if (document === null) return fail("not_found");

    const changed = changeBooking({
      booking: bookingEntity(document),
      event: "decline",
      actor: "photographer",
      now,
    });
    if (!changed.ok) return changed;

    const { payTokenHash: dropped, ...rest } = document;
    void dropped;
    const { note } = decline.value;
    const declined: BookingDocument = {
      ...rest,
      status: changed.value.booking.status,
      ...(note !== undefined && { declineNote: note }),
      updatedAt: now.toISOString(),
    };
    const stored = await repositories.bookings.putIfStatus(
      declined,
      document.status,
    );
    if (!stored.ok) {
      return stored.error.code === "conflict"
        ? { ok: false, error: { code: "transition_not_allowed" } }
        : fail("unavailable");
    }

    // The decline stands whatever follows; a slot left held is reported.
    const freed =
      document.holidaySlot === undefined ||
      (await freeBookingSlot(
        document.holidaySlot,
        repositories,
        context.revalidate,
      ));

    const { language } = document;
    const petName = document.pets[0]?.name;
    const sent = await context.email.sendEmail({
      key: "booking-declined",
      language,
      to: document.client.email,
      data: {
        clientName: document.client.name,
        ...(petName !== undefined && { petName }),
        ...(note !== undefined && { message: note }),
      },
    });
    if (!freed) {
      return {
        ok: false,
        error: { code: "slot_not_freed", emailSent: sent.ok },
      };
    }
    return sent.ok ? { ok: true, value: declined } : fail("email_not_sent");
  } catch {
    return fail("unavailable");
  }
}
