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
  readonly date: string;
  readonly startTime: string;
  readonly endTime: string;
  readonly deliveryDate: string;
}

export interface FormData {
  readonly services: readonly FormService[];
  readonly holidaySlots: readonly FormSlot[];
}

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
}

export function slotKey(slot: FormSlot): string {
  return `${slot.date}T${slot.startTime}`;
}
