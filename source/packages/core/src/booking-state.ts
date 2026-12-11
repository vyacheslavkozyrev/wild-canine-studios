import type { Booking, BookingStatus } from "./entities.js";
import { err, ok, type Result } from "./result.js";

export const BOOKING_STATUSES = [
  "requested",
  "awaiting_deposit",
  "declined",
  "confirmed",
  "cancelled_by_client",
  "cancelled_by_studio",
  "in_editing",
  "gallery_open",
  "delivered",
  "closed",
  "expired",
] as const satisfies readonly BookingStatus[];

export const BOOKING_EVENTS = [
  "approve",
  "decline",
  "expire",
  "depositPaid",
  "photosUploaded",
  "cancelByClient",
  "cancelByStudio",
  "publish",
  "balancePaid",
  "close",
  "restoringPaid",
  "closeAgain",
  "deleteStorage",
] as const;

export type BookingEvent = (typeof BOOKING_EVENTS)[number];

/** Who makes a change: the photographer, a scheduled job, or a verified payment. */
export const BOOKING_ACTORS = ["photographer", "system", "payment"] as const;

export type BookingActor = (typeof BOOKING_ACTORS)[number];

/** What the table needs to know about a booking beyond its status. */
export interface TransitionContext {
  /** The state a closed booking returns to when it is restored. */
  readonly statusBeforeClose?: Booking["statusBeforeClose"];
  /** True once the gallery was reopened by restoring (it has `reopenedUntil`), also after that date passes. */
  readonly reopened?: boolean;
}

/** The target `"statusBeforeClose"` returns to the state before closing. */
export interface BookingTransition {
  readonly event: BookingEvent;
  readonly from: readonly BookingStatus[];
  readonly to: BookingStatus | "statusBeforeClose";
  readonly actor: BookingActor;
  /** Applies only to a gallery reopened by restoring (true) or not (false). */
  readonly reopened?: boolean;
}

/** Every allowed change; any other state and event pair is rejected (F-04 AC-020). */
export const BOOKING_TRANSITIONS: readonly BookingTransition[] = [
  {
    event: "approve",
    from: ["requested"],
    to: "awaiting_deposit",
    actor: "photographer",
  },
  {
    event: "decline",
    from: ["requested", "awaiting_deposit"],
    to: "declined",
    actor: "photographer",
  },
  {
    event: "expire",
    from: ["awaiting_deposit"],
    to: "declined",
    actor: "system",
  },
  {
    event: "depositPaid",
    from: ["awaiting_deposit"],
    to: "confirmed",
    actor: "payment",
  },
  {
    event: "photosUploaded",
    from: ["confirmed"],
    to: "in_editing",
    actor: "photographer",
  },
  {
    event: "cancelByClient",
    from: ["confirmed"],
    to: "cancelled_by_client",
    actor: "photographer",
  },
  {
    event: "cancelByStudio",
    from: ["confirmed"],
    to: "cancelled_by_studio",
    actor: "photographer",
  },
  {
    event: "publish",
    from: ["in_editing"],
    to: "gallery_open",
    actor: "photographer",
  },
  {
    event: "balancePaid",
    from: ["gallery_open"],
    to: "delivered",
    actor: "payment",
  },
  {
    event: "close",
    from: ["gallery_open", "delivered"],
    to: "closed",
    actor: "system",
    reopened: false,
  },
  {
    event: "restoringPaid",
    from: ["closed"],
    to: "statusBeforeClose",
    actor: "payment",
  },
  {
    event: "closeAgain",
    from: ["gallery_open", "delivered"],
    to: "closed",
    actor: "system",
    reopened: true,
  },
  {
    event: "deleteStorage",
    from: ["closed"],
    to: "expired",
    actor: "system",
  },
];

function findTransition(
  status: BookingStatus,
  event: BookingEvent,
  context: TransitionContext,
): BookingTransition | undefined {
  const reopened = context.reopened === true;
  return BOOKING_TRANSITIONS.find(
    (t) =>
      t.event === event &&
      t.from.includes(status) &&
      (t.reopened === undefined || t.reopened === reopened),
  );
}

/**
 * The state after `event`, by the table alone. Guards and effects of single
 * changes wrap this (F-04 T010); on an error the caller keeps the old state.
 */
export function nextState(
  status: BookingStatus,
  event: BookingEvent,
  actor: BookingActor,
  context: TransitionContext = {},
): Result<BookingStatus> {
  const transition = findTransition(status, event, context);
  const to =
    transition?.to === "statusBeforeClose"
      ? context.statusBeforeClose
      : transition?.to;
  if (transition === undefined || to === undefined) {
    return err("transition_not_allowed");
  }
  return transition.actor === actor ? ok(to) : err("actor_not_allowed");
}
