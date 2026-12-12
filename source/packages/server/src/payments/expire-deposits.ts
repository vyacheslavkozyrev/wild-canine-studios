import {
  changeBooking,
  overdueDeposits,
  type BookingDocument,
} from "@wcs/core";
import type { Revalidate } from "../content/change.js";
import type { EmailService } from "../email/send.js";
import type { Repositories } from "../repositories/types.js";
import { bookingEntity } from "./booking-entity.js";
import { freeBookingSlot } from "./slot.js";

// The hourly job that declines the bookings whose deposit deadline has passed
// (F-16 AC-026 to AC-028). Each booking goes through the state machine (event
// `expire`, actor `system`, into `declined`) and is stored conditional on
// `awaiting_deposit`, so two runs or two instances expire it once and send one
// email. A booking whose deposit succeeded is left to the webhook. One failing
// booking never stops the others. The result and the log carry counts and
// booking ids only, never a personal value.

export interface ExpireDepositsContext {
  readonly repositories: Repositories;
  readonly email: Pick<EmailService, "sendEmail">;
  readonly now: Date;
  readonly revalidate?: Revalidate;
  /** Receives counts and booking ids only. */
  readonly log?: (entry: ExpireDepositsLogEntry) => void;
}

export type ExpireDepositsLogEntry =
  | { readonly event: "expired"; readonly bookingId: string }
  | { readonly event: "slot_not_freed"; readonly bookingId: string }
  | { readonly event: "failed"; readonly bookingId: string }
  | { readonly event: "slot_freed_later"; readonly bookingId: string }
  | { readonly event: "list_failed" }
  | { readonly event: "finished"; readonly counts: ExpireDepositsCounts };

export interface ExpireDepositsCounts {
  readonly expired: number;
  /** Paid first, moved meanwhile, or already expired by another run. */
  readonly skipped: number;
  readonly failed: number;
  readonly slotNotFreed: number;
  /** Slots of earlier declined bookings freed by this run's retry. */
  readonly slotFreedLater: number;
}

export interface ExpireDepositsResult extends ExpireDepositsCounts {
  /** Booking ids whose expiry is stored but whose slot is still held. */
  readonly slotNotFreedIds: readonly string[];
  readonly failedIds: readonly string[];
  /** Declined bookings whose held slot this run freed after an earlier failure. */
  readonly slotFreedLaterIds: readonly string[];
  /** False when the bookings could not be listed. */
  readonly listed: boolean;
}

type Outcome = "expired" | "skipped" | "failed" | "slot_not_freed";

async function expireOne(
  document: BookingDocument,
  context: ExpireDepositsContext,
): Promise<Outcome> {
  const { repositories, now } = context;
  const paid = await repositories.payments.listByBooking(document.id);
  if (!paid.ok) return "failed";
  // A recorded success is for the webhook to finish (it confirms the booking).
  if (
    paid.value.some((p) => p.kind === "deposit" && p.status === "succeeded")
  ) {
    return "skipped";
  }
  const changed = changeBooking({
    booking: bookingEntity(document),
    event: "expire",
    actor: "system",
    now,
  });
  if (!changed.ok) return "skipped";

  const { payTokenHash: dropped, ...rest } = document;
  void dropped;
  const declined: BookingDocument = {
    ...rest,
    status: changed.value.booking.status,
    updatedAt: now.toISOString(),
  };
  const stored = await repositories.bookings.putIfStatus(
    declined,
    document.status,
  );
  if (!stored.ok)
    return stored.error.code === "conflict" ? "skipped" : "failed";

  const freed =
    document.holidaySlot === undefined ||
    (await freeBookingSlot(
      document.holidaySlot,
      repositories,
      context.revalidate,
    ));
  const petName = document.pets[0]?.name;
  // A failed email never undoes the expiry.
  await context.email.sendEmail({
    key: "booking-declined",
    language: document.language,
    to: document.client.email,
    data: {
      clientName: document.client.name,
      ...(petName !== undefined && { petName }),
    },
  });
  return freed ? "expired" : "slot_not_freed";
}

// A slot carries no reference to the booking that holds it, so the retry
// infers it: a declined booking with a holiday slot, whose date still shows
// that slot as `held`, and which no requested or awaiting-deposit booking
// refers to, was left held by the declined one (a later booking that took the
// slot would be in one of those states). The list is read once at the start of
// the run, so a request made during the run is seen by the next run only.
const HOLDING_STATUSES: readonly BookingDocument["status"][] = [
  "requested",
  "awaiting_deposit",
];

const slotKey = (slot: NonNullable<BookingDocument["holidaySlot"]>) =>
  `${slot.holidayDateId}|${slot.startTime}`;

async function retryHeldSlots(
  bookings: readonly BookingDocument[],
  context: ExpireDepositsContext,
  skipIds: ReadonlySet<string>,
): Promise<string[]> {
  const inUse = new Set<string>();
  for (const b of bookings) {
    if (b.holidaySlot !== undefined && HOLDING_STATUSES.includes(b.status)) {
      inUse.add(slotKey(b.holidaySlot));
    }
  }
  const freedIds: string[] = [];
  for (const b of bookings) {
    const slot = b.holidaySlot;
    if (
      b.status !== "declined" ||
      slot === undefined ||
      skipIds.has(b.id) ||
      inUse.has(slotKey(slot))
    ) {
      continue;
    }
    try {
      const date = await context.repositories.holidayDates.get(
        slot.holidayDateId,
      );
      if (!date.ok || date.value === null) continue;
      const held = date.value.slots.find((x) => x.startTime === slot.startTime);
      if (held?.status !== "held") continue;
      if (
        await freeBookingSlot(slot, context.repositories, context.revalidate)
      ) {
        freedIds.push(b.id);
      }
    } catch {
      // The next run tries again.
    }
  }
  return freedIds;
}

/** Declines every overdue unpaid booking at `context.now`. Never throws. */
export async function expireOverdueDeposits(
  context: ExpireDepositsContext,
): Promise<ExpireDepositsResult> {
  const log = (entry: ExpireDepositsLogEntry) => {
    try {
      context.log?.(entry);
    } catch {
      // A failing log callback never stops the job.
    }
  };
  let listedBookings: readonly BookingDocument[] = [];
  let listed = true;
  try {
    const found = await context.repositories.bookings.list();
    if (found.ok) listedBookings = found.value;
    else listed = false;
  } catch {
    listed = false;
  }
  if (!listed) log({ event: "list_failed" });

  const overdue = overdueDeposits(
    listedBookings.flatMap((document) =>
      document.depositDeadline === undefined
        ? []
        : [
            {
              document,
              status: document.status,
              depositDeadline: new Date(document.depositDeadline),
              createdAt: new Date(document.createdAt),
            },
          ],
    ),
    context.now,
  );

  let expired = 0;
  let skipped = 0;
  const failedIds: string[] = [];
  const slotNotFreedIds: string[] = [];
  for (const { document } of overdue) {
    let outcome: Outcome;
    try {
      outcome = await expireOne(document, context);
    } catch {
      outcome = "failed";
    }
    if (outcome === "expired") {
      expired += 1;
      log({ event: "expired", bookingId: document.id });
    } else if (outcome === "skipped") {
      skipped += 1;
    } else if (outcome === "failed") {
      failedIds.push(document.id);
      log({ event: "failed", bookingId: document.id });
    } else {
      // The expiry stands; the id lets the next run or the admin see the held slot.
      slotNotFreedIds.push(document.id);
      log({ event: "slot_not_freed", bookingId: document.id });
    }
  }
  const slotFreedLaterIds = await retryHeldSlots(
    listedBookings,
    context,
    new Set(overdue.map((o) => o.document.id)),
  );
  for (const bookingId of slotFreedLaterIds) {
    log({ event: "slot_freed_later", bookingId });
  }
  const counts: ExpireDepositsCounts = {
    expired,
    skipped,
    failed: failedIds.length,
    slotNotFreed: slotNotFreedIds.length,
    slotFreedLater: slotFreedLaterIds.length,
  };
  log({ event: "finished", counts });
  return { ...counts, slotNotFreedIds, failedIds, slotFreedLaterIds, listed };
}
