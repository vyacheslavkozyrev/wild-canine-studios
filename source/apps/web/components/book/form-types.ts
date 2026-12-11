import type { LocalizedText, ServiceAvailability, TimeBand } from "@wcs/core";

// What the booking form reads of the data the page passes down (the page's
// `BookingFormData` has these fields and more), and the one state object the
// form keeps. A client component never imports `@wcs/server`, so the shapes
// are written here.

export interface FormService {
  readonly id: string;
  readonly name: LocalizedText;
  readonly priceCents: number;
  /** A holiday service picks a free slot; any other picks date choices. */
  readonly kind: ServiceAvailability;
}

export interface FormSlot {
  readonly holidayDateId: string;
  readonly date: string;
  readonly startTime: string;
  readonly endTime: string;
  readonly deliveryDate: string;
}

export interface FormData {
  readonly services: readonly FormService[];
  readonly holidaySlots: readonly FormSlot[];
  /** The referral discount, as a percent. */
  readonly discountPercent: number;
  /** The service-area statement, in each language. */
  readonly serviceArea: LocalizedText;
}

/** One pet's fields; `id` keeps a card's identity when another is removed. */
export interface PetEntry {
  readonly id: number;
  readonly name: string;
  readonly breed: string;
  readonly age: string;
}

/** What the referral code check last said (F-14 AC-019); never the referrer. */
export type ReferralStatus =
  "idle" | "checking" | "valid" | "invalid" | "unchecked";

/** One date and time-of-day choice; `id` keeps a row's identity when another is removed. */
export interface DateChoice {
  readonly id: number;
  readonly date: string;
  readonly band: TimeBand | "";
}

/** Everything the visitor has entered; fields of the later parts join it. */
export interface BookingFormState {
  readonly serviceId: string;
  readonly choices: readonly DateChoice[];
  readonly nextChoiceId: number;
  /** The chosen holiday slot, `slotKey(slot)`, or empty. */
  readonly slotKey: string;
  readonly location: string;
  readonly name: string;
  readonly email: string;
  readonly phone: string;
  readonly pets: readonly PetEntry[];
  readonly nextPetId: number;
  readonly concerns: string;
  readonly referralCode: string;
  readonly referralStatus: ReferralStatus;
  readonly notes: string;
  /** The "I am 18 or older" box; never preticked. */
  readonly adult: boolean;
}

export function slotKey(slot: FormSlot): string {
  return `${slot.date}T${slot.startTime}`;
}
