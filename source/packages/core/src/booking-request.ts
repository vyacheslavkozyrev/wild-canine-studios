import { bookingTerms } from "./booking-terms.js";
import type { BookingDocument } from "./booking-documents.js";
import type { PricingSettings, Service } from "./entities.js";
import type { ResolvedReferral } from "./referral.js";
import { err, ok, type Result } from "./result.js";
import { checkServiceRequest } from "./services.js";
import type { SessionRequest } from "./schemas/session-request.js";

/**
 * Identifies a request for the duplicate window (F-14 D4): the service, the
 * email in lower case, and the choices (in date order) or the slot. The same
 * text for the same request, whatever else differs.
 */
export function requestFingerprint(
  request: Pick<
    SessionRequest,
    "serviceId" | "client" | "preferredChoices" | "holidaySlot"
  >,
): string {
  const when = request.holidaySlot
    ? ["slot", request.holidaySlot.holidayDateId, request.holidaySlot.startTime]
    : [
        "dates",
        ...[...(request.preferredChoices ?? [])]
          .map((choice) => `${choice.date}:${choice.band}`)
          .sort(),
      ];
  return JSON.stringify([
    request.serviceId,
    request.client.email.trim().toLowerCase(),
    ...when,
  ]);
}

/**
 * The stored booking for a validated request received at `now` (F-14 AC-022,
 * AC-023): status `requested`, the terms built from the service and pricing
 * settings in force (never from the client), the referral resolved by
 * `resolveReferralCode`, the choices or the held slot. An unknown or inactive
 * service is `service_inactive`; a date choice the service does not take is
 * refused by `checkServiceRequest`.
 */
export function buildRequestedBooking(
  request: SessionRequest,
  service: Service | undefined,
  settings: PricingSettings,
  referral: ResolvedReferral | undefined,
  now: Date,
  id: string,
): Result<BookingDocument> {
  if (!service || service.id !== request.serviceId) {
    return err("service_inactive", ["serviceId"]);
  }
  const hasChoices = request.preferredChoices !== undefined;
  const checked = checkServiceRequest(service, {
    // Date-and-band choices stand in for preferred times: only whether any
    // were given matters to the service's kind.
    preferredTimes: hasChoices ? [now] : [],
    holidaySlot: request.holidaySlot,
  });
  if (!checked.ok) return checked;
  const terms = bookingTerms(service, settings);
  if (!terms.ok) return terms;

  const at = now.toISOString();
  return ok({
    id,
    type: "booking",
    client: { ...request.client },
    pets: request.pets.map((pet) => ({ ...pet })),
    childrenFirstNames: [...request.childrenFirstNames],
    otherAdults: request.otherAdults.map((adult) => ({ ...adult })),
    ...(request.concerns !== undefined && { concerns: request.concerns }),
    location: request.location,
    preferredTimes: [],
    ...(request.preferredChoices && {
      preferredChoices: request.preferredChoices.map((choice) => ({
        ...choice,
      })),
    }),
    ...(request.holidaySlot && { holidaySlot: { ...request.holidaySlot } }),
    serviceId: service.id,
    terms: terms.value,
    ...(referral && { referral: { ...referral.referral } }),
    ...(request.notes !== undefined && { notes: request.notes }),
    language: request.language,
    status: "requested",
    reschedules: [],
    fingerprint: requestFingerprint(request),
    createdAt: at,
    updatedAt: at,
  });
}
