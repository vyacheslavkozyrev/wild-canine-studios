import type {
  BookingDocument,
  ReleaseChoice,
  Service,
  ServiceDocument,
  TimeBand,
} from "@wcs/core";
import type { EmailService } from "../email/send.js";
import type { Repositories } from "../repositories/types.js";
import type { AdultSigningLink } from "./request-release.js";

// The emails of a stored request: the receipt and the studio notice (F-14
// AC-025, AC-026, AC-028) and the signing link of each other adult (F-15
// AC-015, AC-016). A send never fails the request; the email service logs the
// message key and the outcome only, and nothing here logs: the link carries a
// secret token.

export interface RequestEmailContext {
  readonly email: Pick<EmailService, "sendEmail">;
  /** Needed to write the date of a holiday slot. */
  readonly repositories: Pick<Repositories, "holidayDates" | "studioSettings">;
}

/** What the client chose in the release, for the receipt (F-15 AC-017). */
const CHOICES: Record<"en" | "es", Record<ReleaseChoice, string>> = {
  en: {
    private: "Private: no photos shared",
    pet_only: "Photos of your pet only",
    portfolio_only: "Photos in the portfolio only",
    full_promotion: "Photos in the portfolio and in promotion",
  },
  es: {
    private: "Privado: no se comparten fotos",
    pet_only: "Solo fotos de su mascota",
    portfolio_only: "Fotos solo en el portafolio",
    full_promotion: "Fotos en el portafolio y en la promoción",
  },
};

/** The page the adult opens: the Spanish site has its own path (F-15 AC-015). */
export function signingLink(
  siteUrl: string,
  language: "en" | "es",
  token: string,
): string {
  const base = siteUrl.replace(/\/+$/, "");
  return `${base}${language === "es" ? "/es" : ""}/release/${token}`;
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

/** One signing request per adult; each send is independent and never throws. */
async function sendSigningRequests(
  booking: BookingDocument,
  adults: readonly AdultSigningLink[],
  context: RequestEmailContext,
): Promise<void> {
  if (adults.length === 0) return;
  const studio = await context.repositories.studioSettings.get();
  const siteUrl = studio.ok ? studio.value?.siteUrl : undefined;
  if (siteUrl === undefined) return;
  const petName = booking.pets[0]?.name;
  await Promise.allSettled(
    adults.map((adult) =>
      context.email.sendEmail({
        key: "release-signing-request",
        language: booking.language,
        to: adult.request.adult.email,
        data: {
          adultName: adult.request.adult.name,
          clientName: booking.client.name,
          ...(petName !== undefined && { petName }),
          signingLink: signingLink(siteUrl, booking.language, adult.token),
        },
      }),
    ),
  );
}

/**
 * Sends the receipt to the client, the notification to the studio and the
 * signing link to each other adult. Call it after the booking is stored; it
 * never throws and returns nothing.
 */
export async function sendRequestEmails(
  booking: BookingDocument,
  services: readonly Pick<ServiceDocument | Service, "id" | "name">[],
  context: RequestEmailContext,
  release?: {
    readonly choice: ReleaseChoice;
    readonly adults: readonly AdultSigningLink[];
  },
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
          ...(release !== undefined && {
            releaseSummary: CHOICES[booking.language][release.choice],
            adultsCount: String(release.adults.length),
          }),
        },
      }),
      context.email.sendEmail({
        key: "new-booking-request",
        language: "en",
        data: common,
      }),
      sendSigningRequests(booking, release?.adults ?? [], context),
    ]);
  } catch {
    // The request is stored; a missing email is never shown to the visitor.
  }
}
