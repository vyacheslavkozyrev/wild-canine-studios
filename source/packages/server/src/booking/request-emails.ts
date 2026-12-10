import type {
  BookingDocument,
  Service,
  ServiceDocument,
  TimeBand,
} from "@wcs/core";
import type { EmailService } from "../email/send";
import type { Repositories } from "../repositories/types";

// The two emails of a stored request (F-14 AC-025, AC-026, AC-028). A send
// never fails the request; the email service logs the message key and the
// outcome only, and nothing here logs.

export interface RequestEmailContext {
  readonly email: Pick<EmailService, "sendEmail">;
  /** Needed to write the date of a holiday slot. */
  readonly repositories: Pick<Repositories, "holidayDates">;
}

const BANDS: Record<"en" | "es", Record<TimeBand, string>> = {
  en: {
    morning: "morning",
    midday: "midday",
    afternoon: "afternoon",
    golden_hour: "golden hour",
  },
  es: {
    morning: "por la mañana",
    midday: "al mediodía",
    afternoon: "por la tarde",
    golden_hour: "en la hora dorada",
  },
};

const LOCALES = { en: "en-US", es: "es-US" } as const;

function formatDay(date: string, language: "en" | "es"): string {
  return new Intl.DateTimeFormat(LOCALES[language], {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
}

function formatTime(time: string, language: "en" | "es"): string {
  return new Intl.DateTimeFormat(LOCALES[language], {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(new Date(`2000-01-01T${time}:00Z`));
}

async function holidayText(
  booking: BookingDocument,
  context: RequestEmailContext,
): Promise<string | undefined> {
  const slot = booking.holidaySlot;
  if (!slot) return undefined;
  const found = await context.repositories.holidayDates.get(slot.holidayDateId);
  if (!found.ok || found.value === null) return undefined;
  const { language } = booking;
  return `${formatDay(found.value.date, language)}, ${formatTime(slot.startTime, language)}`;
}

/** The preferred dates or the slot, written in the request's language. */
async function preferredDates(
  booking: BookingDocument,
  context: RequestEmailContext,
): Promise<string | undefined> {
  const { language } = booking;
  const choices = booking.preferredChoices ?? [];
  if (choices.length > 0) {
    return choices
      .map(
        (choice) =>
          `${formatDay(choice.date, language)} (${BANDS[language][choice.band]})`,
      )
      .join("; ");
  }
  return holidayText(booking, context);
}

/**
 * Sends the receipt to the client and the notification to the studio. Call it
 * after the booking is stored; it never throws and returns nothing.
 */
export async function sendRequestEmails(
  booking: BookingDocument,
  services: readonly Pick<ServiceDocument | Service, "id" | "name">[],
  context: RequestEmailContext,
): Promise<void> {
  try {
    const service = services.find((s) => s.id === booking.serviceId);
    const serviceName = service?.name[booking.language];
    const petName = booking.pets[0]?.name;
    const dates = await preferredDates(booking, context).catch(() => undefined);
    const common = {
      clientName: booking.client.name,
      ...(petName !== undefined && { petName }),
      ...(serviceName !== undefined && { serviceName }),
    };
    // Independent sends: the studio is told even if the receipt fails.
    await Promise.allSettled([
      context.email.sendEmail({
        key: "booking-received",
        language: booking.language,
        to: booking.client.email,
        data: {
          ...common,
          ...(dates !== undefined && { preferredDates: dates }),
        },
      }),
      context.email.sendEmail({
        key: "new-booking-request",
        language: "en",
        data: common,
      }),
    ]);
  } catch {
    // The request is stored; a missing email is never shown to the visitor.
  }
}
