import type {
  CalendarDate,
  LocalizedText,
  ServiceAvailability,
} from "@wcs/core";
import { createContentReader } from "../content/read";
import type { Repositories } from "../repositories/types";
import type { RequestGuard } from "./request-guard";

// The read function behind the booking form and the public referral-code check
// (F-14 AC-002, AC-004, AC-007, AC-008, AC-021, AC-032). It returns no slot
// status and no client data, and never throws: an unreadable store is
// `unavailable`. Nothing here logs; a code is never logged.

export interface BookingFormService {
  readonly id: string;
  readonly name: LocalizedText;
  readonly priceCents: number;
  /** A holiday service picks a free slot; any other picks date choices. */
  readonly kind: ServiceAvailability;
}

export interface BookingFormSlot {
  /** The holiday date the slot belongs to; a request names it with the start time. */
  readonly holidayDateId: string;
  readonly date: CalendarDate;
  readonly startTime: string;
  readonly endTime: string;
  readonly deliveryDate: CalendarDate;
}

export interface BookingFormData {
  /** The active services, in their sort order. */
  readonly services: readonly BookingFormService[];
  /** The free slots of the offered holiday dates, in date and time order. */
  readonly holidaySlots: readonly BookingFormSlot[];
  /** The referral discount, as a percent. */
  readonly discountPercent: number;
  /** The service-area statement, in each language. */
  readonly serviceArea: LocalizedText;
}

export type BookingFormResult =
  | { readonly ok: true; readonly value: BookingFormData }
  | { readonly ok: false; readonly error: { readonly code: "unavailable" } };

const unavailable = { ok: false, error: { code: "unavailable" } } as const;

export async function bookingFormData(
  repositories: Repositories,
  now: Date,
): Promise<BookingFormResult> {
  const reader = createContentReader(repositories);
  const [services, offer, free, pricing, studio] = await Promise.all([
    reader.activeServices(),
    reader.currentHolidayOffer(now),
    reader.freeHolidaySlots(now),
    reader.pricingSettings(),
    reader.studioSettings(),
  ]);
  if (!services.ok || !offer.ok || !free.ok || !pricing.ok || !studio.ok) {
    return unavailable;
  }
  const delivery = new Map(
    (offer.value?.dates ?? []).map((d) => [d.id, d.deliveryDate]),
  );
  const holidaySlots: BookingFormSlot[] = [];
  for (const day of free.value) {
    const deliveryDate = delivery.get(day.id);
    if (deliveryDate === undefined) return unavailable;
    for (const slot of day.slots) {
      holidaySlots.push({
        holidayDateId: day.id,
        date: day.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        deliveryDate,
      });
    }
  }
  return {
    ok: true,
    value: {
      services: services.value.map((s) => ({
        id: s.id,
        name: s.name,
        priceCents: s.priceCents,
        kind: s.availability,
      })),
      holidaySlots,
      discountPercent: pricing.value.referralDiscountPercent,
      serviceArea: studio.value.serviceArea.statement,
    },
  };
}

export type CheckReferralCodeResult =
  | {
      readonly ok: true;
      readonly valid: true;
      readonly discountPercent: number;
    }
  | { readonly ok: true; readonly valid: false }
  | {
      readonly ok: false;
      readonly error: { readonly code: "rate_limited" | "unavailable" };
    };

/**
 * The public referral-code check of the form. It counts against the same
 * hourly limit as a request (a counter of its own per address), so codes cannot
 * be guessed; it tells nothing
 * about the referrer.
 */
export async function checkReferralCode(
  code: string,
  context: {
    readonly repositories: Repositories;
    readonly guard: RequestGuard<unknown>;
    /** The visitor's address, used only for the rate limit. */
    readonly address: string;
  },
): Promise<CheckReferralCodeResult> {
  if (!context.guard.checkReferralCode(context.address).ok) {
    return { ok: false, error: { code: "rate_limited" } };
  }
  const checked = await createContentReader(
    context.repositories,
  ).checkReferralCode(code);
  if (!checked.ok) return { ok: false, error: { code: "unavailable" } };
  return checked.value.valid
    ? { ok: true, valid: true, discountPercent: checked.value.discountPercent }
    : { ok: true, valid: false };
}
