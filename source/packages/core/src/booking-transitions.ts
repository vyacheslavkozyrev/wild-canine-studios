import { nextState } from "./booking-state.js";
import type { BookingActor, BookingEvent } from "./booking-state.js";
import { studioInstant } from "./calendar.js";
import type {
  Booking,
  HolidayDate,
  Id,
  Instant,
  Payment,
  PricingSettings,
  Release,
} from "./entities.js";
import { releaseStatus } from "./release.js";
import { err, ok, type Result } from "./result.js";
import { isPositiveWhole } from "./validate.js";

const HOUR_MS = 3_600_000;

type DepositPayment = Pick<Payment, "id" | "amountCents">;

/** What the caller must do besides storing the booking's new state. */
export type BookingEffect =
  | ({ readonly kind: "holdSlot" | "bookSlot" | "freeSlot" } & NonNullable<
      Booking["holidaySlot"]
    >)
  /** The deposit actually paid is owed back, never the current setting. */
  | {
      readonly kind: "refundDeposit";
      readonly paymentId: Id;
      readonly amountCents: number;
    }
  /** Its amount comes from `computeReferralShare`. */
  | { readonly kind: "earnReferralShare"; readonly referrerId: Id };

export interface BookingChange {
  readonly booking: Booking;
  readonly effects: readonly BookingEffect[];
}

export interface BookingChangeInput {
  readonly booking: Booking;
  readonly event: BookingEvent;
  readonly actor: BookingActor;
  readonly now: Instant;
  /** `approve`: the deposit wait. */
  readonly settings?: Pick<PricingSettings, "depositWaitHours">;
  /** `approve`: the booking's releases; the client's one is required. */
  readonly releases?: readonly Release[];
  /** `approve` of a booking without a holiday slot: the agreed time. */
  readonly agreedTime?: Instant;
  /** `approve` of a holiday booking: the date of its held slot. */
  readonly holidayDate?: HolidayDate;
  /** `depositPaid`: the payment received; `cancelByStudio`: the deposit paid. */
  readonly depositPayment?: DepositPayment;
  /** `close`/`closeAgain`: whether the gallery was reopened by restoring. */
  readonly reopened?: boolean;
}

export const isTime = (t: unknown): t is Date =>
  t instanceof Date && !Number.isNaN(t.getTime());

/** Holding the slot is the only effect of a request (F-04 AC-024). */
export function requestEffects(booking: Booking): BookingEffect[] {
  return booking.holidaySlot
    ? [{ kind: "holdSlot", ...booking.holidaySlot }]
    : [];
}

function approvedTime(input: BookingChangeInput): Result<Instant> {
  const { booking, holidayDate, now } = input;
  const slot = booking.holidaySlot;
  if (slot && holidayDate?.id !== slot.holidayDateId) {
    return err("invalid_input", ["holidayDate"]);
  }
  const field = slot ? "holidaySlot" : "agreedTime";
  const time =
    slot && holidayDate
      ? studioInstant(holidayDate.date, slot.startTime, {
          date: ["holidayDate"],
          time: [field],
        })
      : ok(input.agreedTime);
  if (!time.ok) return time;
  const at = time.value;
  if (!isTime(at) || at.getTime() <= now.getTime()) {
    return err("invalid_time", [field]);
  }
  return ok(at);
}

function approve(input: BookingChangeInput): Result<Partial<Booking>> {
  const { booking, releases = [], settings, now } = input;
  if (!releaseStatus(booking, releases).clientReleasePresent) {
    return err("client_release_missing", ["releases"]);
  }
  const agreedTime = approvedTime(input);
  if (!agreedTime.ok) return agreedTime;
  const hours = settings?.depositWaitHours;
  if (!isPositiveWhole(hours)) {
    return err("invalid_hours", ["settings", "depositWaitHours"]);
  }
  const depositDeadline = new Date(now.getTime() + hours * HOUR_MS);
  return ok({ agreedTime: agreedTime.value, depositDeadline });
}

const refund = (payment: DepositPayment): BookingEffect => ({
  kind: "refundDeposit",
  paymentId: payment.id,
  amountCents: payment.amountCents,
});

type Guarded = { update: Partial<Booking>; effects: BookingEffect[] };

/** The guards, record changes and effects of one event, beyond the table. */
function guardAndEffects(input: BookingChangeInput): Result<Guarded> {
  const { booking, event, now, depositPayment } = input;
  const { holidaySlot: slot, referral } = booking;
  const done = (effects: BookingEffect[], update = {}) =>
    ok({ update, effects });
  const slotEffect = (kind: "bookSlot" | "freeSlot"): BookingEffect[] =>
    slot ? [{ kind, ...slot }] : [];
  switch (event) {
    case "approve": {
      const update = approve(input);
      return update.ok ? done([], update.value) : update;
    }
    case "expire": {
      const deadline = booking.depositDeadline;
      if (!isTime(deadline) || now.getTime() < deadline.getTime()) {
        return err("deposit_deadline_not_reached", ["depositDeadline"]);
      }
      return done(slotEffect("freeSlot"));
    }
    case "depositPaid":
      if (!depositPayment) return err("invalid_input", ["depositPayment"]);
      return done(slotEffect("bookSlot"), {
        depositPaymentId: depositPayment.id,
      });
    case "decline":
    case "cancelByClient":
      return done(slotEffect("freeSlot"));
    case "cancelByStudio":
      if (!depositPayment || depositPayment.id !== booking.depositPaymentId) {
        return err("invalid_input", ["depositPayment"]);
      }
      return done([...slotEffect("freeSlot"), refund(depositPayment)]);
    case "balancePaid":
      return done(
        referral
          ? [{ kind: "earnReferralShare", referrerId: referral.referrerId }]
          : [],
      );
    case "close":
    case "closeAgain":
      // The table allows only these two states here; restoring returns to it.
      return done([], {
        statusBeforeClose:
          booking.status === "delivered" ? "delivered" : "gallery_open",
      });
    default:
      return done([]);
  }
}

/**
 * Applies one event: the table of `nextState`, then the event's guards. On an
 * error the caller keeps the booking as it was and runs no effect.
 */
export function changeBooking(
  input: BookingChangeInput,
): Result<BookingChange> {
  const { booking, event, actor, now, depositPayment } = input;
  if (!isTime(now)) return err("invalid_time", ["now"]);
  // A deposit paid after a decline, by hand or by the deposit wait expiring, is
  // owed back (F-04 AC-025). `expired` (photos deleted) kept its deposit: no refund.
  const late = event === "depositPaid" && booking.status === "declined";
  if (late && actor === "payment" && depositPayment) {
    return ok({ booking, effects: [refund(depositPayment)] });
  }
  const status = nextState(booking.status, event, actor, {
    statusBeforeClose: booking.statusBeforeClose,
    reopened: input.reopened,
  });
  if (!status.ok) return status;
  const guarded = guardAndEffects(input);
  if (!guarded.ok) return guarded;
  const { update, effects } = guarded.value;
  return ok({
    booking: { ...booking, ...update, status: status.value },
    effects,
  });
}
