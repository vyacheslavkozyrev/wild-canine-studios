import {
  changeBooking,
  validateCancellation,
  type BookingDocument,
  type PaymentDocument,
} from "@wcs/core";
import type { Revalidate } from "../content/change.js";
import type { EmailService } from "../email/send.js";
import type { Repositories } from "../repositories/types.js";
import type { ApproveError } from "./approve.js";
import { formatStudioTime } from "./approve.js";
import { bookingEntity } from "./booking-entity.js";
import type { PaymentGateway } from "./gateway.js";
import { freeBookingSlot } from "./slot.js";
import { refundPaymentId } from "./webhook.js";

// The photographer cancels a confirmed booking for the client (the deposit is
// kept) or for the studio (the deposit is refunded) (F-16 AC-030 to AC-035).
// The studio's cancel records a pending refund payment, asks Stripe (the
// idempotency key comes from the payment id, so a retry never refunds twice),
// and only when Stripe accepts it moves the booking, conditional on
// `confirmed`. A Stripe failure leaves the booking, the slot and the emails as
// they were. A failed email never undoes a cancellation. Nothing here logs and
// no error carries a value.

export type CancelError =
  | ApproveError
  /** No key set: the refund cannot be asked; nothing changed. */
  | { readonly code: "not_configured" }
  /** Stripe refused or was unreachable; nothing changed, the photographer may retry. */
  | { readonly code: "refund_failed" }
  /** The deposit record or its payment intent is missing: no retry can help; the photographer refunds it in the Stripe dashboard. */
  | { readonly code: "no_deposit_to_refund" }
  /** The cancellation is stored but the held slot could not be freed: the admin frees it by hand. */
  | { readonly code: "slot_not_freed"; readonly emailSent: boolean };

export type CancelResult =
  | { readonly ok: true; readonly value: BookingDocument }
  | { readonly ok: false; readonly error: CancelError };

export interface CancelContext {
  readonly repositories: Repositories;
  readonly email: Pick<EmailService, "sendEmail">;
  readonly now: Date;
  readonly revalidate?: Revalidate;
}

export interface CancelByStudioContext extends CancelContext {
  readonly gateway: PaymentGateway;
}

const fail = (
  code:
    | "not_found"
    | "unavailable"
    | "email_not_sent"
    | "refund_failed"
    | "no_deposit_to_refund",
) => ({ ok: false, error: { code } }) as const;

/** The booking's cancellation is stored; frees its slot and sends the email. */
async function finish(
  document: BookingDocument,
  cancelled: BookingDocument,
  key: "booking-cancelled-by-client" | "booking-cancelled-by-studio",
  context: CancelContext,
): Promise<CancelResult> {
  const freed =
    document.holidaySlot === undefined ||
    (await freeBookingSlot(
      document.holidaySlot,
      context.repositories,
      context.revalidate,
    ));
  const { language, agreedTime } = document;
  const petName = document.pets[0]?.name;
  const sent = await context.email.sendEmail({
    key,
    language,
    to: document.client.email,
    data: {
      clientName: document.client.name,
      ...(petName !== undefined && { petName }),
      ...(agreedTime !== undefined && {
        sessionDate: formatStudioTime(agreedTime, language),
      }),
    },
  });
  if (!freed) {
    return {
      ok: false,
      error: { code: "slot_not_freed", emailSent: sent.ok },
    };
  }
  return sent.ok ? { ok: true, value: cancelled } : fail("email_not_sent");
}

/** Moves the booking to its cancelled state, conditional on its old state. */
async function storeCancellation(
  document: BookingDocument,
  status: BookingDocument["status"],
  note: string | undefined,
  now: Date,
  repositories: Repositories,
): Promise<
  | { ok: true; value: BookingDocument }
  | { ok: false; error: { code: "transition_not_allowed" | "unavailable" } }
> {
  const cancelled: BookingDocument = {
    ...document,
    status,
    ...(note !== undefined && { cancellationNote: note }),
    updatedAt: now.toISOString(),
  };
  const stored = await repositories.bookings.putIfStatus(
    cancelled,
    document.status,
  );
  if (stored.ok) return { ok: true, value: cancelled };
  return {
    ok: false,
    error: {
      code:
        stored.error.code === "conflict"
          ? "transition_not_allowed"
          : "unavailable",
    },
  };
}

/** Cancels a confirmed booking for the client; the deposit is kept. Never throws. */
export async function cancelByClient(
  id: string,
  input: unknown,
  context: CancelContext,
): Promise<CancelResult> {
  const { repositories, now } = context;
  try {
    const cancellation = validateCancellation(input);
    if (!cancellation.ok) return cancellation;
    const found = await repositories.bookings.get(id);
    if (!found.ok) return fail("unavailable");
    const document = found.value;
    if (document === null) return fail("not_found");
    const changed = changeBooking({
      booking: bookingEntity(document),
      event: "cancelByClient",
      actor: "photographer",
      now,
    });
    if (!changed.ok) return changed;
    const stored = await storeCancellation(
      document,
      changed.value.booking.status,
      cancellation.value.note,
      now,
      repositories,
    );
    if (!stored.ok) return stored;
    return finish(
      document,
      stored.value,
      "booking-cancelled-by-client",
      context,
    );
  } catch {
    return fail("unavailable");
  }
}

/** Cancels a confirmed booking for the studio and refunds the deposit first. Never throws. */
export async function cancelByStudio(
  id: string,
  input: unknown,
  context: CancelByStudioContext,
): Promise<CancelResult> {
  const { repositories, now } = context;
  try {
    const cancellation = validateCancellation(input);
    if (!cancellation.ok) return cancellation;
    const found = await repositories.bookings.get(id);
    if (!found.ok) return fail("unavailable");
    const document = found.value;
    if (document === null) return fail("not_found");
    if (document.depositPaymentId === undefined) {
      // A confirmed booking always has its deposit; refuse the state, not Stripe.
      return fail("no_deposit_to_refund");
    }
    const paid = await repositories.payments.get(document.depositPaymentId);
    if (!paid.ok) return fail("unavailable");
    const deposit = paid.value;
    if (deposit === null || deposit.kind !== "deposit") {
      return fail("no_deposit_to_refund");
    }

    // The rules decide first: a booking in another state never reaches Stripe.
    const changed = changeBooking({
      booking: bookingEntity(document),
      event: "cancelByStudio",
      actor: "photographer",
      now,
      depositPayment: { id: deposit.id, amountCents: deposit.amountCents },
    });
    if (!changed.ok) return changed;
    const refunded = await requestRefund(deposit, context);
    if (!refunded.ok) return refunded;

    const stored = await storeCancellation(
      document,
      changed.value.booking.status,
      cancellation.value.note,
      now,
      repositories,
    );
    if (!stored.ok) return stored;
    return finish(
      document,
      stored.value,
      "booking-cancelled-by-studio",
      context,
    );
  } catch {
    return fail("unavailable");
  }
}

const MAX_REFUND_ATTEMPTS = 20;

/**
 * Finds the refund payment to use: the first attempt that is not `failed`. A
 * refund Stripe answered as failed is final (its idempotency key would only
 * return the same failure), so the next try is a new attempt with a new id and
 * key. A pending refund, or one whose outcome is unknown, keeps its key.
 */
async function currentRefund(
  depositId: string,
  repositories: Repositories,
): Promise<
  { ok: true; id: string; existing: PaymentDocument | null } | { ok: false }
> {
  for (let attempt = 1; attempt <= MAX_REFUND_ATTEMPTS; attempt += 1) {
    const id = refundPaymentId(depositId, attempt);
    const found = await repositories.payments.get(id);
    if (!found.ok) return { ok: false };
    if (found.value?.status !== "failed") {
      return { ok: true, id, existing: found.value };
    }
  }
  return { ok: false };
}

/**
 * Records the pending refund payment (a retry finds it by its id and reuses
 * it) and asks Stripe once with the payment id as the idempotency key. A refund
 * already succeeded is not asked again. Only a definite failure (Stripe refused
 * or answered `failed`) marks the payment `failed`, and the next try is a new
 * attempt; an unreachable Stripe leaves it pending, so the retry keeps the key.
 */
async function requestRefund(
  deposit: PaymentDocument,
  context: CancelByStudioContext,
): Promise<{ ok: true } | { ok: false; error: CancelError }> {
  const { repositories, gateway, now } = context;
  const at = now.toISOString();
  if (deposit.stripePaymentIntentId === undefined) {
    return fail("no_deposit_to_refund");
  }
  if (!gateway.configured) {
    return { ok: false, error: { code: "not_configured" } };
  }
  const current = await currentRefund(deposit.id, repositories);
  if (!current.ok) return fail("unavailable");
  const { id: refundId, existing } = current;
  if (existing?.status === "succeeded") return { ok: true };
  const pending: PaymentDocument = {
    ...(existing ?? {
      id: refundId,
      type: "payment",
      bookingId: deposit.bookingId,
      kind: "refund",
      ...(deposit.stripeCheckoutSessionId !== undefined && {
        stripeCheckoutSessionId: deposit.stripeCheckoutSessionId,
      }),
      stripeEventIds: [],
      amountCents: deposit.amountCents,
      at,
      createdAt: at,
    }),
    stripePaymentIntentId: deposit.stripePaymentIntentId,
    status: "pending",
    updatedAt: at,
  };
  const recorded = await repositories.payments.put(pending);
  if (!recorded.ok) return fail("unavailable");

  const requested = await gateway.refundDeposit({
    paymentId: refundId,
    paymentIntentId: deposit.stripePaymentIntentId,
    amountCents: deposit.amountCents,
  });
  if (!requested.ok) {
    if (requested.error === "not_configured") {
      return { ok: false, error: { code: "not_configured" } };
    }
    // Unreachable: the outcome is unknown, the payment stays pending and the retry keeps the key.
    if (requested.error === "rejected") {
      await repositories.payments.put({
        ...pending,
        status: "failed",
        updatedAt: at,
      });
    }
    return fail("refund_failed");
  }
  const accepted = await repositories.payments.put({
    ...pending,
    stripeRefundId: requested.value.refundId,
    status: requested.value.status,
  });
  if (!accepted.ok) return fail("unavailable");
  return requested.value.status === "failed"
    ? fail("refund_failed")
    : { ok: true };
}
