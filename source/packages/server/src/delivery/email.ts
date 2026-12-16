import {
  markEmailFailed,
  markEmailResent,
  markEmailSent,
  type OrderDocument,
} from "@wcs/core";
import type { EmailService, SendEmailReason } from "../email/send.js";
import {
  formatStudioDate,
  galleryLink,
  linkSecretOf,
} from "../gallery/publish.js";
import { deriveLinkToken } from "../gallery/secrets.js";
import type { Repositories } from "../repositories/types.js";

// The delivery email (F-20 AC-025 to AC-028, AC-030). Sent once per paid
// order: an order already marked `sent` is left alone, so a repeated webhook or
// confirm never sends a second one. A failure is recorded on the order with a
// code and never thrown, so the payment and the delivery stand; a later call
// sends it again. The email holds the gallery link, the close date, the count,
// and the rules link, never the password or a download URL. Nothing is logged.

export type DeliveryEmailFailure =
  "not_configured" | "send_failed" | "text_missing";

export type DeliveryEmailResult =
  | { readonly result: "sent" }
  | { readonly result: "skipped" }
  | { readonly result: "failed"; readonly reason: DeliveryEmailFailure };

export interface DeliveryEmailContext {
  readonly repositories: Repositories;
  readonly email: Pick<EmailService, "sendEmail">;
  readonly now: Date;
  /** The origin the links start with: `SITE_URL`, else the studio settings' site URL. */
  readonly siteUrl?: string | undefined;
  /** The secret the gallery link token is derived from; defaults to `GALLERY_COOKIE_SECRET`. */
  readonly linkSecret?: string | undefined;
  /** The admin's resend: sends even when the email was sent before and records the new time (AC-029). */
  readonly resend?: boolean | undefined;
}

function failureOf(reason: SendEmailReason): DeliveryEmailFailure {
  if (reason === "not_configured") return "not_configured";
  if (reason === "template_unavailable" || reason === "template_invalid") {
    return "text_missing";
  }
  return "send_failed";
}

/** Records the outcome on the order; one reload on a conflict. Never throws. */
async function record(
  bookingId: string,
  repositories: Repositories,
  at: string,
  outcome: { readonly sent: true } | { readonly reason: string },
  resend: boolean,
): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const found = await repositories.orders.getByBooking(bookingId);
    if (!found.ok || found.value === null) return;
    const order: OrderDocument = found.value;
    const marked =
      "sent" in outcome
        ? (resend ? markEmailResent : markEmailSent)(order, { at })
        : markEmailFailed(order, { reason: outcome.reason, at });
    if (!marked.ok || !marked.value.changed) return;
    const written = await repositories.orders.put(
      { ...marked.value.order, version: order.version + 1 },
      order.version,
    );
    if (written.ok || written.error.code !== "conflict") return;
  }
}

export async function sendDeliveryEmail(
  bookingId: string,
  context: DeliveryEmailContext,
): Promise<DeliveryEmailResult> {
  const { repositories } = context;
  const at = context.now.toISOString();
  const resend = context.resend === true;
  const failed = async (
    reason: DeliveryEmailFailure,
  ): Promise<DeliveryEmailResult> => {
    try {
      await record(bookingId, repositories, at, { reason }, resend);
    } catch {
      // The failure stays unrecorded; the next call tries again.
    }
    return { result: "failed", reason };
  };
  try {
    const found = await repositories.orders.getByBooking(bookingId);
    if (!found.ok) return { result: "failed", reason: "send_failed" };
    const order = found.value;
    if (
      order === null ||
      order.status !== "paid" ||
      (!resend && order.delivery?.emailState === "sent")
    ) {
      return { result: "skipped" };
    }

    const booking = await repositories.bookings.get(bookingId);
    if (!booking.ok || booking.value === null) return failed("send_failed");
    const document = booking.value;
    const studio = await repositories.studioSettings.get();
    const siteUrl =
      context.siteUrl ?? (studio.ok ? studio.value?.siteUrl : undefined);
    const gallery = await repositories.galleries.getByBooking(bookingId);
    const secret = linkSecretOf(context);
    if (secret === undefined) return failed("not_configured");
    if (siteUrl === undefined || !gallery.ok || gallery.value === null) {
      return failed("send_failed");
    }

    const base = siteUrl.replace(/\/+$/, "");
    const language = document.language;
    const petName = document.pets[0]?.name;
    const sent = await context.email.sendEmail({
      key: "delivery",
      language,
      to: document.client.email,
      data: {
        clientName: document.client.name,
        ...(petName !== undefined && { petName }),
        galleryLink: galleryLink(
          siteUrl,
          language,
          deriveLinkToken(bookingId, secret),
        ),
        photoCount: String(order.chosenPhotoIds.length),
        closesOn: formatStudioDate(gallery.value.closesAt, language),
        rulesLink: `${base}${language === "es" ? "/es" : ""}/policies/gallery`,
      },
    });
    if (!sent.ok) return failed(failureOf(sent.reason));
    await record(bookingId, repositories, at, { sent: true }, resend);
    return { result: "sent" };
  } catch {
    return { result: "failed", reason: "send_failed" };
  }
}
