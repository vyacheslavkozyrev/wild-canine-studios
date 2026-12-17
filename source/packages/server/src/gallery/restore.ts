import { canRestore, restoringFee } from "@wcs/core";
import type { PaymentGateway } from "../payments/gateway.js";
import type { Repositories } from "../repositories/types.js";
import { galleryIsOpen } from "./open.js";
import { restorableDatesOf } from "./closed-offer.js";
import { hashSecret } from "./secrets.js";

// Restoring a closed gallery (F-21 AC-014 to AC-016, AC-019). Pay calls `startRestoring` with the link only (no password,
// no cookie). The fee is read here from the pricing settings through `core`, never from a
// request, and only passed to the gateway. Nothing here logs; a result carries no token.

/** A restoring Checkout session lasts this long: inside Stripe's 30 minutes to 24 hours. */
const SESSION_SECONDS = 23 * 60 * 60;

/** The most tries of one Pay when a concurrent one moves the gallery. */
const MAX_ATTEMPTS = 3;

export type StartRestoringResult =
  /** Send the client to Stripe Checkout at `url`. */
  | { readonly kind: "checkout"; readonly url: string }
  | { readonly kind: "unknown_link" }
  /** The gallery is open, expired, past `deleteAfter` or purged. */
  | { readonly kind: "not_available" }
  | { readonly kind: "not_configured" }
  | { readonly kind: "payment_failed" }
  | { readonly kind: "unavailable" };

export interface StartRestoringContext {
  readonly repositories: Repositories;
  readonly gateway: Pick<
    PaymentGateway,
    "configured" | "createRestoringCheckout" | "expireCheckout"
  >;
}

const unavailable = { kind: "unavailable" } as const;

/**
 * Pay on the closed page. Refuses, with no Stripe call, a gallery that is open, expired, past
 * `deleteAfter` or purged, and unset payments. A session still open from an earlier Pay is
 * expired before the next opens, so the booking has one open session. Never throws.
 */
export async function startRestoring(
  token: string,
  now: Date,
  context: StartRestoringContext,
): Promise<StartRestoringResult> {
  const { repositories, gateway } = context;
  try {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const found = await repositories.galleries.getByLinkTokenHash(
        hashSecret(token),
      );
      if (!found.ok) return unavailable;
      const gallery = found.value;
      const booking =
        gallery === null
          ? undefined
          : await repositories.bookings.get(gallery.bookingId);
      if (booking !== undefined && !booking.ok) return unavailable;
      const document = booking?.value ?? null;
      if (gallery === null || document === null)
        return { kind: "unknown_link" };

      if (galleryIsOpen(gallery, document, now))
        return { kind: "not_available" };
      const dates = restorableDatesOf(gallery);
      const restorable = canRestore(dates, document.status, now);
      if (!restorable.ok || !restorable.value) return { kind: "not_available" };
      if (!gateway.configured) return { kind: "not_configured" };

      const settings = await repositories.pricingSettings.get();
      if (!settings.ok || settings.value === null) return unavailable;
      const fee = restoringFee(dates, document.status, settings.value, now);
      if (!fee.ok) return unavailable;

      const earlier = gallery.restoring;
      if (
        earlier !== undefined &&
        Date.parse(earlier.expiresAt) > now.getTime()
      ) {
        const voided = await gateway.expireCheckout(earlier.checkoutSessionId);
        if (!voided.ok) return { kind: "payment_failed" };
      }

      const expiresAt = Math.floor(now.getTime() / 1000) + SESSION_SECONDS;
      const opened = await gateway.createRestoringCheckout({
        bookingId: document.id,
        // One attempt per stored version: a retry of the same write opens no second session.
        attemptId: `${gallery.id}-v${gallery.version}`,
        amountCents: fee.value,
        customerEmail: document.client.email,
        returnPath: `/${document.language}/gallery/${token}`,
        locale: document.language,
        expiresAt,
      });
      if (!opened.ok)
        return opened.error === "not_configured"
          ? { kind: "not_configured" }
          : { kind: "payment_failed" };

      const written = await repositories.galleries.put(
        {
          ...gallery,
          restoring: {
            checkoutSessionId: opened.value.sessionId,
            expiresAt: new Date(expiresAt * 1000).toISOString(),
          },
          updatedAt: now.toISOString(),
          version: gallery.version + 1,
        },
        gallery.version,
      );
      if (written.ok) return { kind: "checkout", url: opened.value.url };
      // The session is not stored: void it so the booking keeps one open session (AC-016).
      await gateway.expireCheckout(opened.value.sessionId);
      if (written.error.code !== "conflict") return unavailable;
    }
    return unavailable;
  } catch {
    return unavailable;
  }
}
