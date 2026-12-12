import type {
  Booking,
  BookingDocument,
  Release,
  ReleaseDocument,
} from "@wcs/core";

// The booking and release documents as the `core` entities its rules take:
// instants as `Date`; the rules read only the fields they know.

/** The booking of a document, for `changeBooking`. */
export function bookingEntity(document: BookingDocument): Booking {
  const { preferredTimes, agreedTime, depositDeadline, reschedules } = document;
  return {
    ...document,
    preferredTimes: preferredTimes.map((t) => new Date(t)),
    agreedTime: agreedTime === undefined ? undefined : new Date(agreedTime),
    depositDeadline:
      depositDeadline === undefined ? undefined : new Date(depositDeadline),
    reschedules: reschedules.map((r) => ({
      ...r,
      at: new Date(r.at),
      from: new Date(r.from),
      to: new Date(r.to),
    })),
  };
}

/** The release of a document; its change history is not needed by the rules. */
export function releaseEntity(document: ReleaseDocument): Release {
  return { ...document, signedAt: new Date(document.signedAt), changes: [] };
}
