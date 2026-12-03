import { describe, expect, expectTypeOf, it } from "vitest";
import type { BookingStatus } from "../src/entities";
import {
  BOOKING_ACTORS,
  BOOKING_EVENTS,
  BOOKING_STATUSES,
  nextState,
  type BookingActor,
  type BookingEvent,
  type TransitionContext,
} from "../src/booking-state";

type Row = [
  BookingStatus,
  BookingEvent,
  BookingActor,
  BookingStatus,
  TransitionContext?,
];

const reopened = { reopened: true } as const;
const notReopened = { reopened: false } as const;

/** AC-020 written out on its own, so the table is checked against the story. */
const allowed: Row[] = [
  ["requested", "approve", "photographer", "awaiting_deposit"],
  ["requested", "decline", "photographer", "declined"],
  ["awaiting_deposit", "decline", "photographer", "declined"],
  ["awaiting_deposit", "expire", "system", "declined"],
  ["awaiting_deposit", "depositPaid", "payment", "confirmed"],
  ["confirmed", "photosUploaded", "photographer", "in_editing"],
  ["confirmed", "cancelByClient", "photographer", "cancelled_by_client"],
  ["confirmed", "cancelByStudio", "photographer", "cancelled_by_studio"],
  ["in_editing", "publish", "photographer", "gallery_open"],
  ["gallery_open", "balancePaid", "payment", "delivered"],
  ["gallery_open", "close", "system", "closed", notReopened],
  ["delivered", "close", "system", "closed", notReopened],
  [
    "closed",
    "restoringPaid",
    "payment",
    "gallery_open",
    { statusBeforeClose: "gallery_open" },
  ],
  [
    "closed",
    "restoringPaid",
    "payment",
    "delivered",
    { statusBeforeClose: "delivered" },
  ],
  ["gallery_open", "closeAgain", "system", "closed", reopened],
  ["delivered", "closeAgain", "system", "closed", reopened],
  ["closed", "deleteStorage", "system", "expired"],
];

const contexts: TransitionContext[] = [
  {},
  reopened,
  { statusBeforeClose: "gallery_open" },
  { statusBeforeClose: "delivered", reopened: true },
];

const isAllowed = (
  status: BookingStatus,
  event: BookingEvent,
  context: TransitionContext,
) =>
  allowed.some(
    ([s, e, , , c = {}]) =>
      s === status &&
      e === event &&
      (c.reopened === undefined ||
        c.reopened === (context.reopened ?? false)) &&
      (c.statusBeforeClose === undefined ||
        c.statusBeforeClose === context.statusBeforeClose),
  );

const rejected = BOOKING_STATUSES.flatMap((status) =>
  BOOKING_EVENTS.flatMap((event) =>
    contexts
      .filter((context) => !isAllowed(status, event, context))
      .map((context) => [status, event, context] as const),
  ),
);

describe("F-04 booking state machine", () => {
  it("F-04 AC-020 lists every booking status once", () => {
    expectTypeOf<
      (typeof BOOKING_STATUSES)[number]
    >().toEqualTypeOf<BookingStatus>();
    expect(new Set(BOOKING_STATUSES).size).toBe(BOOKING_STATUSES.length);
  });

  it.each(allowed)(
    "F-04 AC-020 %s --%s by %s--> %s",
    (status, event, actor, to, context) => {
      expect(nextState(status, event, actor, context)).toEqual({
        ok: true,
        value: to,
      });
    },
  );

  it.each(allowed)(
    "F-04 AC-021 rejects %s --%s by any actor but %s",
    (status, event, actor, _to, context) => {
      for (const other of BOOKING_ACTORS.filter((a) => a !== actor)) {
        expect(nextState(status, event, other, context)).toEqual({
          ok: false,
          error: { code: "actor_not_allowed" },
        });
      }
    },
  );

  it("F-04 AC-020 has exactly the events of the story", () => {
    expect(new Set(BOOKING_EVENTS)).toEqual(new Set(allowed.map(([, e]) => e)));
  });

  it.each(rejected)(
    "F-04 AC-021 rejects %s --%s (context %j) for every actor",
    (status, event, context) => {
      for (const actor of BOOKING_ACTORS) {
        expect(nextState(status, event, actor, context)).toEqual({
          ok: false,
          error: { code: "transition_not_allowed" },
        });
      }
    },
  );

  it("F-04 AC-021 closes a reopened gallery only with closeAgain", () => {
    expect(nextState("gallery_open", "close", "system", reopened)).toEqual({
      ok: false,
      error: { code: "transition_not_allowed" },
    });
    expect(nextState("delivered", "closeAgain", "system")).toEqual({
      ok: false,
      error: { code: "transition_not_allowed" },
    });
  });

  it("F-04 AC-021 rejects restoring without the state before closing", () => {
    expect(nextState("closed", "restoringPaid", "payment")).toEqual({
      ok: false,
      error: { code: "transition_not_allowed" },
    });
  });
});
