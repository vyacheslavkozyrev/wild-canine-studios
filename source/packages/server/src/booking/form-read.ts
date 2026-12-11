import type {
  CalendarDate,
  LocalizedText,
  ServiceAvailability,
} from "@wcs/core";
import { createContentReader } from "../content/read.js";
import type { Repositories } from "../repositories/types.js";
import { releaseTexts, type ReleaseText } from "../release/texts.js";
import type { RequestGuard } from "./request-guard.js";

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

/** One published text in each language, with its version (F-15 AC-002, AC-007). */
export interface BookingFormText {
  readonly version: string;
  readonly title: LocalizedText;
  /** Markdown. */
  readonly body: LocalizedText;
}

/** The session rules and the photo release the form shows and names by version. */
export interface BookingFormTexts {
  readonly rules: BookingFormText;
  readonly release: BookingFormText;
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
  /**
   * The published rules and release; `null` when they cannot be read, which
   * the form's section shows as an error with a retry and no send (F-15 AC-002).
   */
  readonly texts: BookingFormTexts | null;
}

export type BookingFormResult =
  | { readonly ok: true; readonly value: BookingFormData }
  | { readonly ok: false; readonly error: { readonly code: "unavailable" } };

const unavailable = { ok: false, error: { code: "unavailable" } } as const;

function both(en: ReleaseText, es: ReleaseText): BookingFormText {
  return {
    version: en.version,
    title: { en: en.title, es: es.title },
    body: { en: en.body, es: es.body },
  };
}

async function formTexts(
  repositories: Repositories,
): Promise<BookingFormTexts | null> {
  const [en, es] = await Promise.all([
    releaseTexts(repositories, "en"),
    releaseTexts(repositories, "es"),
  ]);
  if (!en.ok || !es.ok) return null;
  return {
    rules: both(en.value.rules, es.value.rules),
    release: both(en.value.release, es.value.release),
  };
}

export async function bookingFormData(
  repositories: Repositories,
  now: Date,
): Promise<BookingFormResult> {
  const reader = createContentReader(repositories);
  const [services, offer, free, pricing, studio, texts] = await Promise.all([
    reader.activeServices(),
    reader.currentHolidayOffer(now),
    reader.freeHolidaySlots(now),
    reader.pricingSettings(),
    reader.studioSettings(),
    formTexts(repositories),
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
      texts,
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
