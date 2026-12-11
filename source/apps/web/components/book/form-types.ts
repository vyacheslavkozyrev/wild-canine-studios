import type {
  LocalizedText,
  ReleaseChoice,
  ServiceAvailability,
  TimeBand,
} from "@wcs/core";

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

/** One published text in each language (F-15 AC-002, AC-007); `body` is Markdown. */
export interface FormText {
  readonly version: string;
  readonly title: LocalizedText;
  readonly body: LocalizedText;
}

/** The rules and release the section shows, and whose versions a request names. */
export interface FormTexts {
  readonly rules: FormText;
  readonly release: FormText;
}

export interface FormData {
  readonly services: readonly FormService[];
  readonly holidaySlots: readonly FormSlot[];
  /** The referral discount, as a percent. */
  readonly discountPercent: number;
  /** The service-area statement, in each language. */
  readonly serviceArea: LocalizedText;
  /** `null` when the policy texts cannot be read: the section shows an error and no send. */
  readonly texts: FormTexts | null;
}

/** One pet's fields; `id` keeps a card's identity when another is removed. */
export interface PetEntry {
  readonly id: number;
  readonly name: string;
  readonly breed: string;
  readonly age: string;
}

/** One child's first name; `id` keeps a row's identity when another is removed. */
export interface NameEntry {
  readonly id: number;
  readonly name: string;
}

/** One other adult's name and email. */
export interface AdultEntry {
  readonly id: number;
  readonly name: string;
  readonly email: string;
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
  /** The rules box; never preticked (F-15 AC-003). */
  readonly rulesAccepted: boolean;
  /** The release choice; none when the form opens (F-15 AC-005). */
  readonly releaseChoice: ReleaseChoice | "";
  /** The partner or shelter box; never preticked (F-15 AC-006). */
  readonly partnerShare: boolean;
  readonly partnerName: string;
  /** "A child is in the photos"; never preticked (F-15 AC-010). */
  readonly childPresent: boolean;
  readonly children: readonly NameEntry[];
  readonly nextChildId: number;
  /** The other adults in the photos, none to five (F-15 AC-013). */
  readonly adults: readonly AdultEntry[];
  readonly nextAdultId: number;
  /** The typed signature (F-15 AC-009). */
  readonly signatureName: string;
  /** The consent box: 18 or older, rules and release read; never preticked. */
  readonly signatureConsent: boolean;
}

export function slotKey(slot: FormSlot): string {
  return `${slot.date}T${slot.startTime}`;
}
