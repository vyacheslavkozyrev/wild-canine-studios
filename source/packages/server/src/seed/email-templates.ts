import type { EmailTemplateInput } from "@wcs/core";
import { CLIENT_TEMPLATES_PART_TWO } from "./email-templates-clients.js";

// The launch texts of the email messages (F-09 D3, AC-005), first part (the
// second part is in `email-templates-clients.ts`): the
// three studio messages (English only) and four client messages in English and
// Spanish ("usted"). A text is Markdown with `{placeholder}` names from the
// catalog in `core`; it states no price, deposit or period itself, the
// catalog's placeholders carry them. The photographer edits them afterwards
// (the seed never overwrites a stored one).

const STUDIO_TEMPLATES: readonly EmailTemplateInput[] = [
  {
    key: "new-booking-request",
    subject: { en: "New booking request from {clientName}" },
    body: {
      en: [
        "{clientName} sent a booking request for {petName}.",
        "",
        "Service: {serviceName}",
        "",
        "Open the request: {adminLink}",
      ].join("\n"),
    },
  },
  {
    key: "booking-confirmed-studio",
    subject: { en: "Booking confirmed: {clientName}, {sessionDate}" },
    body: {
      en: [
        "The booking of {clientName} for {petName} is confirmed.",
        "",
        "Session: {sessionDate} at {sessionTime}",
        "",
        "Open the booking: {adminLink}",
      ].join("\n"),
    },
  },
  {
    key: "release-signed-notice",
    subject: { en: "Photo release signed by {signerName}" },
    body: {
      en: [
        "{signerName} ({signerRole}) signed the photo release for the booking of {clientName}, for {petName}.",
        "",
        "Open the booking: {adminLink}",
      ].join("\n"),
    },
  },
  {
    key: "review-submitted",
    subject: { en: "New review from {clientName}" },
    body: {
      en: [
        "{clientName} left a review with a rating of {rating}.",
        "",
        "Read it and decide whether to publish it: {adminLink}",
      ].join("\n"),
    },
  },
];

const CLIENT_TEMPLATES: readonly EmailTemplateInput[] = [
  {
    key: "booking-received",
    subject: {
      en: "We received your booking request",
      es: "Recibimos su solicitud de reserva",
    },
    body: {
      en: [
        "Hello {clientName},",
        "",
        "Thank you for your booking request for {petName}. We have it and will read it with care.",
        "",
        "Service: {serviceName}",
        "",
        "Preferred dates: {preferredDates}",
        "",
        "Photo release: {releaseSummary}",
        "",
        "Adults on the release: {adultsCount}. Each other adult was sent a link by email and must sign the release before the session.",
        "",
        "We will write to you soon to say whether we can offer a session. Nothing is charged until we approve your request.",
        "",
        "{studioName}",
        "",
        "{studioEmail}",
      ].join("\n"),
      es: [
        "Hola {clientName}:",
        "",
        "Gracias por su solicitud de reserva para {petName}. La hemos recibido y la revisaremos con atención.",
        "",
        "Servicio: {serviceName}",
        "",
        "Fechas preferidas: {preferredDates}",
        "",
        "Autorización de fotografías: {releaseSummary}",
        "",
        "Adultos en la autorización: {adultsCount}. A cada uno de los demás adultos se le envió un enlace por correo y debe firmar la autorización antes de la sesión.",
        "",
        "Le escribiremos pronto para decirle si podemos ofrecerle una sesión. No se cobra nada hasta que aprobemos su solicitud.",
        "",
        "{studioName}",
        "",
        "{studioEmail}",
      ].join("\n"),
    },
  },
  {
    key: "release-copy",
    subject: {
      en: "Your signed photo release",
      es: "Su autorización de fotografías firmada",
    },
    body: {
      en: [
        "Hello {clientName},",
        "",
        "Thank you for signing the photo release for {petName}. Your signed copy is attached to this email as a PDF. Please keep it for your records.",
        "",
        "If you have any question about it, write to us at {studioEmail}.",
        "",
        "{studioName}",
      ].join("\n"),
      es: [
        "Hola {clientName}:",
        "",
        "Gracias por firmar la autorización de fotografías de {petName}. Su copia firmada va adjunta a este correo en formato PDF. Por favor, guárdela para sus registros.",
        "",
        "Si tiene alguna pregunta, escríbanos a {studioEmail}.",
        "",
        "{studioName}",
      ].join("\n"),
    },
  },
  {
    key: "release-signing-request",
    subject: {
      en: "Please sign the photo release for {petName}",
      es: "Por favor, firme la autorización de fotografías de {petName}",
    },
    body: {
      en: [
        "Hello {adultName},",
        "",
        "{clientName} booked a photo session for {petName} and named you as an adult who may be in the photos. The photo release must be signed by every adult named on it. Please open the link below, read the release and sign it before the session:",
        "",
        "{signingLink}",
        "",
        "If you were not expecting this email, you can ignore it or write to us at {studioEmail}.",
        "",
        "{studioName}",
      ].join("\n"),
      es: [
        "Hola {adultName}:",
        "",
        "{clientName} reservó una sesión de fotos para {petName} y lo indicó a usted como un adulto que puede aparecer en las fotografías. La autorización de fotografías debe ser firmada por cada adulto que figura en ella. Por favor, abra el enlace siguiente, lea la autorización y fírmela antes de la sesión:",
        "",
        "{signingLink}",
        "",
        "Si no esperaba este correo, puede ignorarlo o escribirnos a {studioEmail}.",
        "",
        "{studioName}",
      ].join("\n"),
    },
  },
  {
    key: "booking-approved",
    subject: {
      en: "Your booking is approved: please pay the deposit",
      es: "Su reserva está aprobada: por favor, pague el depósito",
    },
    body: {
      en: [
        "Hello {clientName},",
        "",
        "Good news: we approved your booking for {petName}.",
        "",
        "Service: {serviceName}",
        "",
        "Session date: {sessionDate}",
        "",
        "To hold the date, please pay the deposit of {depositAmount} by {paymentDeadline}. The session is confirmed when the deposit is paid.",
        "",
        "Pay the deposit: {paymentLink}",
        "",
        "{studioName}",
        "",
        "{studioEmail}",
      ].join("\n"),
      es: [
        "Hola {clientName}:",
        "",
        "Buenas noticias: aprobamos su reserva para {petName}.",
        "",
        "Servicio: {serviceName}",
        "",
        "Fecha de la sesión: {sessionDate}",
        "",
        "Para reservar la fecha, por favor pague el depósito de {depositAmount} antes del {paymentDeadline}. La sesión queda confirmada cuando se paga el depósito.",
        "",
        "Pagar el depósito: {paymentLink}",
        "",
        "{studioName}",
        "",
        "{studioEmail}",
      ].join("\n"),
    },
  },
];

/** All 16 launch templates. */
export function launchEmailTemplates(): readonly EmailTemplateInput[] {
  return [
    ...CLIENT_TEMPLATES,
    ...CLIENT_TEMPLATES_PART_TWO,
    ...STUDIO_TEMPLATES,
  ];
}
