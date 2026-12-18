/**
 * The catalog of the messages the site sends (F-09 D1, D2). The subject and
 * body of each message are stored texts; what is fixed here is the key, the
 * recipient, the placeholders a text may use, whether an attachment is
 * allowed, and the sample data used by previews.
 */

export type EmailRecipient = "client" | "studio";

/** A `text` is plain text; a `link` must be an https address. */
export type EmailPlaceholderKind = "text" | "link";

export interface EmailPlaceholder {
  readonly name: string;
  readonly required: boolean;
  readonly kind: EmailPlaceholderKind;
}

export interface EmailMessageDefinition {
  readonly key: string;
  readonly recipient: EmailRecipient;
  /** The plain name shown to the admin. */
  readonly name: string;
  /** When the message is sent, in words for the admin. */
  readonly sentWhen: string;
  readonly placeholders: readonly EmailPlaceholder[];
  readonly attachmentAllowed: boolean;
  /** A value for every placeholder, used by previews and tests. */
  readonly sample: Readonly<Record<string, string>>;
}

/** Allowed in every message; their values come from the studio settings. */
export const STUDIO_PLACEHOLDERS: readonly string[] = [
  "studioName",
  "studioEmail",
  "studioPhone",
  "ownerFirstName",
  "siteUrl",
];

const text = (name: string, required = false): EmailPlaceholder => ({
  name,
  required,
  kind: "text",
});
const link = (name: string, required = false): EmailPlaceholder => ({
  name,
  required,
  kind: "link",
});

const SAMPLE: Readonly<Record<string, string>> = {
  clientName: "Jordan Rivera",
  petName: "Biscuit",
  serviceName: "Standard session",
  preferredDates: "Saturday, March 14 or Sunday, March 15",
  releaseSummary: "Photos of your pet only",
  adultsCount: "2",
  message: "We are fully booked on that date.",
  adultName: "Alex Rivera",
  signerName: "Alex Rivera",
  signerRole: "Second adult",
  sessionDate: "Saturday, March 14, 2026",
  sessionTime: "10:00 AM",
  location: "Deerfield Park, Buffalo Grove",
  depositAmount: "$20.00",
  paymentDeadline: "Wednesday, March 4, 2026",
  closesOn: "Monday, May 18, 2026",
  deletesOn: "Tuesday, May 18, 2027",
  restoringFee: "$20.00",
  rating: "5",
  signingLink: "https://wildcaninestudios.com/release/sample-token",
  paymentLink: "https://checkout.stripe.com/c/pay/sample",
  galleryLink: "https://wildcaninestudios.com/gallery/sample-token",
  password: "K7M2QX4P",
  photoCount: "25",
  rulesLink: "https://wildcaninestudios.com/policies/gallery",
  reviewLink: "https://wildcaninestudios.com/review/sample-token",
  adminLink: "https://wildcaninestudios.com/admin/bookings/sample",
};

function message(
  key: string,
  recipient: EmailRecipient,
  name: string,
  sentWhen: string,
  placeholders: readonly EmailPlaceholder[],
  attachmentAllowed = false,
): EmailMessageDefinition {
  const sample: Record<string, string> = {};
  for (const placeholder of placeholders) {
    const value = SAMPLE[placeholder.name];
    if (value !== undefined) sample[placeholder.name] = value;
  }
  return {
    key,
    recipient,
    name,
    sentWhen,
    placeholders,
    attachmentAllowed,
    sample,
  };
}

export const EMAIL_MESSAGES: readonly EmailMessageDefinition[] = [
  message(
    "booking-received",
    "client",
    "Booking request received",
    "Right after a client sends a booking request.",
    [
      text("clientName", true),
      text("petName"),
      text("serviceName"),
      text("preferredDates"),
      text("releaseSummary"),
      text("adultsCount"),
    ],
  ),
  message(
    "release-copy",
    "client",
    "Signed photo release copy",
    "After the photo release is signed; carries the signed copy as a PDF.",
    [text("clientName", true), text("petName")],
    true,
  ),
  message(
    "release-signing-request",
    "client",
    "Photo release to sign",
    "When another person must sign the photo release.",
    [
      text("adultName", true),
      text("clientName", true),
      text("petName"),
      link("signingLink", true),
    ],
  ),
  message(
    "booking-approved",
    "client",
    "Booking approved, deposit to pay",
    "When the studio approves a request; carries the deposit payment link.",
    [
      text("clientName", true),
      text("petName"),
      text("serviceName"),
      text("sessionDate"),
      text("depositAmount"),
      text("paymentDeadline"),
      link("paymentLink", true),
    ],
  ),
  message(
    "booking-declined",
    "client",
    "Booking declined",
    "When the studio declines a request; carries the studio's message when one is given.",
    [text("clientName", true), text("petName"), text("message")],
  ),
  message(
    "booking-confirmed",
    "client",
    "Booking confirmed",
    "After the deposit is paid and the session is confirmed.",
    [
      text("clientName", true),
      text("petName"),
      text("serviceName"),
      text("sessionDate"),
      text("sessionTime"),
      text("location"),
    ],
  ),
  message(
    "booking-cancelled-by-client",
    "client",
    "Booking cancelled by the client",
    "After a client cancels a booking.",
    [text("clientName", true), text("petName"), text("sessionDate")],
  ),
  message(
    "booking-cancelled-by-studio",
    "client",
    "Booking cancelled by the studio",
    "After the studio cancels a booking.",
    [text("clientName", true), text("petName"), text("sessionDate")],
  ),
  message(
    "gallery-published",
    "client",
    "Gallery link and password",
    "When the studio publishes a client's gallery or changes its password.",
    [
      text("clientName", true),
      text("petName"),
      link("galleryLink", true),
      text("closesOn"),
      text("password", true),
    ],
  ),
  message(
    "gallery-access-resent",
    "client",
    "Gallery link sent again",
    "When the studio sends the gallery link again.",
    [text("clientName", true), link("galleryLink", true), text("closesOn")],
  ),
  message(
    "gallery-closing-reminder",
    "client",
    "Gallery closing soon",
    "About 7 days before a client's gallery closes.",
    [
      text("clientName", true),
      text("petName"),
      link("galleryLink", true),
      text("closesOn", true),
      link("rulesLink"),
    ],
  ),
  message(
    "gallery-deletion-reminder",
    "client",
    "Photos will be deleted soon",
    "About 30 days before a closed gallery's photos are deleted.",
    [
      text("clientName", true),
      text("petName"),
      link("galleryLink", true),
      text("deletesOn", true),
      text("restoringFee"),
      link("rulesLink"),
    ],
  ),
  message(
    "delivery",
    "client",
    "Photos ready to download",
    "After an order is paid and the originals are ready.",
    [
      text("clientName", true),
      text("petName"),
      link("galleryLink", true),
      text("photoCount"),
      text("closesOn"),
      link("rulesLink"),
    ],
  ),
  message(
    "review-invitation",
    "client",
    "Review invitation",
    "Some time after delivery, asking for a review.",
    [
      text("clientName", true),
      text("petName"),
      link("reviewLink", true),
      text("closesOn"),
    ],
  ),
  message(
    "new-booking-request",
    "studio",
    "New booking request",
    "When a client sends a booking request.",
    [
      text("clientName", true),
      text("petName"),
      text("serviceName"),
      link("adminLink"),
    ],
  ),
  message(
    "booking-confirmed-studio",
    "studio",
    "Booking confirmed (studio copy)",
    "When a booking is confirmed after the deposit.",
    [
      text("clientName", true),
      text("petName"),
      text("sessionDate"),
      text("sessionTime"),
      link("adminLink"),
    ],
  ),
  message(
    "release-signed-notice",
    "studio",
    "Photo release signed",
    "When an adult signs the photo release; names the signer, never the choice.",
    [
      text("clientName", true),
      text("petName"),
      text("signerName", true),
      text("signerRole"),
      link("adminLink"),
    ],
  ),
  message(
    "review-submitted",
    "studio",
    "New review",
    "When a client submits a review.",
    [text("clientName", true), text("rating"), link("adminLink")],
  ),
];

/** The definition of a message, or undefined when the key is not in the catalog. */
export function emailMessage(key: string): EmailMessageDefinition | undefined {
  return EMAIL_MESSAGES.find((definition) => definition.key === key);
}
