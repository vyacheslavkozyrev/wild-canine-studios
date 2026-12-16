import {
  orderZipState,
  queueZip,
  type OrderHistoryEntry,
  type ZipFailureReason,
  type ZipState,
} from "@wcs/core";
import type { EmailService } from "../email/send.js";
import { failZip } from "../orders/apply-payment.js";
import type { Repositories } from "../repositories/types.js";
import { sendDeliveryEmail, type DeliveryEmailFailure } from "./email.js";
import {
  notConfiguredDeliveryZipQueue,
  type DeliveryZipQueue,
} from "./queue.js";

// The admin's view and actions on a booking's delivery (F-20 AC-023, AC-029,
// AC-046). Reads and writes go through the repositories; the zip message goes
// through the zip queue and the email through the delivery email sender. No
// result holds a link, a file name or a client address.

/** How many times a write is retried when another write came first. */
const MAX_ATTEMPTS = 4;

const DELIVERY_HISTORY_KINDS = new Set<OrderHistoryEntry["kind"]>([
  "paid",
  "zip_queued",
  "zip_ready",
  "zip_failed",
  "delivery_email_sent",
  "delivery_email_failed",
]);

export interface DeliveryAdminContext {
  readonly repositories: Repositories;
  readonly now: Date;
  readonly zipQueue?: DeliveryZipQueue | undefined;
  readonly email?: Pick<EmailService, "sendEmail"> | undefined;
  readonly siteUrl?: string | undefined;
  readonly linkSecret?: string | undefined;
}

export interface DeliveryView {
  readonly zipState: ZipState;
  readonly zipReason?: ZipFailureReason | undefined;
  readonly zipSizeBytes?: number | undefined;
  readonly zipReadyAt?: string | undefined;
  readonly emailState?: "sent" | "failed" | undefined;
  readonly emailReason?: string | undefined;
  readonly emailSentAt?: string | undefined;
  /** False when no zip queue is set up: the zip stays preparing (AC-046). */
  readonly queueConfigured: boolean;
  readonly history: readonly OrderHistoryEntry[];
}

/** What the admin delivery section shows; `null` while the booking has no paid order. */
export async function readDelivery(
  bookingId: string,
  context: DeliveryAdminContext,
): Promise<DeliveryView | null> {
  try {
    const found = await context.repositories.orders.getByBooking(bookingId);
    if (!found.ok || found.value === null || found.value.status !== "paid") {
      return null;
    }
    const order = found.value;
    const delivery = order.delivery;
    return {
      zipState: orderZipState(order),
      zipReason: delivery?.zipReason,
      zipSizeBytes: delivery?.zipSizeBytes,
      zipReadyAt: delivery?.zipReadyAt,
      emailState: delivery?.emailState,
      emailReason: delivery?.emailReason,
      emailSentAt: delivery?.emailSentAt,
      queueConfigured: (context.zipQueue ?? notConfiguredDeliveryZipQueue)
        .configured,
      history: order.history.filter((entry) =>
        DELIVERY_HISTORY_KINDS.has(entry.kind),
      ),
    };
  } catch {
    return null;
  }
}

export type RebuildZipResult =
  | { readonly kind: "queued" }
  | { readonly kind: "not_paid" }
  /** The zip is already `preparing` or `ready`. */
  | { readonly kind: "not_failed" }
  | { readonly kind: "unavailable" };

/** Builds the zip: a `none` or `failed` zip becomes `preparing` and gets one message (AC-023). */
export async function rebuildZip(
  bookingId: string,
  context: DeliveryAdminContext,
): Promise<RebuildZipResult> {
  const { repositories, now } = context;
  try {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const found = await repositories.orders.getByBooking(bookingId);
      if (!found.ok) return { kind: "unavailable" };
      const current = found.value;
      if (current === null || current.status !== "paid") {
        return { kind: "not_paid" };
      }
      const state = orderZipState(current);
      if (state !== "failed" && state !== "none") return { kind: "not_failed" };
      const queued = queueZip(current, { at: now.toISOString() });
      if (!queued.ok || !queued.value.changed) return { kind: "not_failed" };
      const written = await repositories.orders.put(
        { ...queued.value.order, version: current.version + 1 },
        current.version,
      );
      if (!written.ok) {
        if (written.error.code === "conflict") continue;
        return { kind: "unavailable" };
      }
      const sent = await (
        context.zipQueue ?? notConfiguredDeliveryZipQueue
      ).enqueue(bookingId);
      // Not configured stays preparing (AC-046); a real send failure marks it failed again.
      if (!sent.ok && sent.reason === "unavailable") {
        await failZip(bookingId, context);
        return { kind: "unavailable" };
      }
      return { kind: "queued" };
    }
    return { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

export type ResendDeliveryEmailResult =
  | { readonly kind: "sent" }
  | { readonly kind: "not_paid" }
  | { readonly kind: "failed"; readonly reason: DeliveryEmailFailure };

/** Sends the delivery email again and records the new time; refused for an unpaid order (AC-029). */
export async function resendDeliveryEmail(
  bookingId: string,
  context: DeliveryAdminContext,
): Promise<ResendDeliveryEmailResult> {
  try {
    const found = await context.repositories.orders.getByBooking(bookingId);
    if (!found.ok) return { kind: "failed", reason: "send_failed" };
    if (found.value === null || found.value.status !== "paid") {
      return { kind: "not_paid" };
    }
    if (context.email === undefined) {
      return { kind: "failed", reason: "not_configured" };
    }
    const result = await sendDeliveryEmail(bookingId, {
      repositories: context.repositories,
      email: context.email,
      now: context.now,
      siteUrl: context.siteUrl,
      linkSecret: context.linkSecret,
      resend: true,
    });
    if (result.result === "sent") return { kind: "sent" };
    if (result.result === "skipped") return { kind: "not_paid" };
    return { kind: "failed", reason: result.reason };
  } catch {
    return { kind: "failed", reason: "send_failed" };
  }
}
