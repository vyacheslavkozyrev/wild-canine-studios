import {
  galleryVisibleState,
  normalisePassword,
  type BookingDocument,
  type GalleryDocument,
} from "@wcs/core";
import type { PaymentGateway } from "../payments/gateway.js";
import type { Repositories } from "../repositories/types.js";
import { closedPageOf, type ClosedPage } from "./closed-offer.js";
import type { GalleryAttemptGuard } from "./attempt-guard.js";
import { linkSecretOf } from "./publish.js";
import { hashSecret, verifySecret } from "./secrets.js";
import { signUnlock, type UnlockCookie } from "./unlock-cookie.js";

// The client opens a gallery with its link and password (F-18 AC-012 to AC-014, AC-016,
// AC-019, AC-023). The page and its route call this; nobody else. The order is fixed: an
// attempt the guard refuses is never compared (so the answer is the same for an unknown and a
// known link); an unknown link counts as a wrong try and answers `unknown_link`; a closed
// gallery gives the closed notice and no password form; the password is compared in constant
// time. Nothing here logs, and no result carries the token, the password or a hash.

/** What the web caller passes as the address when it has none; the guard then limits the link only. */
const NO_ADDRESS = "unknown";

export type OpenGalleryResult =
  /** The password is right: set `cookie` and show the gallery. */
  | { readonly kind: "opened"; readonly cookies: readonly UnlockCookie[] }
  /** The link does not work: the same answer for every unknown token. */
  | { readonly kind: "unknown_link" }
  | { readonly kind: "wrong_password"; readonly triesLeft: number }
  | { readonly kind: "refused"; readonly retryAfterSeconds: number }
  /** Past its close date: the closed notice, no form, no photos. */
  | ClosedPage
  | { readonly kind: "unavailable" };

export interface OpenGalleryContext {
  readonly repositories: Repositories;
  readonly guard: GalleryAttemptGuard;
  readonly now: Date;
  /** The trusted forwarding address; `"unknown"` or empty counts as none. */
  readonly address?: string | undefined;
  /** The secret the unlock cookie is signed with; defaults to `GALLERY_COOKIE_SECRET`. */
  readonly linkSecret?: string | undefined;
  /** The payment gateway; without one the closed page cannot offer Pay (F-21 AC-015). */
  readonly gateway?: Pick<PaymentGateway, "configured"> | undefined;
}

/**
 * The gallery paths of both languages. The unlock cookie is set on each, so the language
 * switch keeps the visitor unlocked (F-18 AC-018) and no other path receives it (AC-015). The
 * third path is the gallery's own API, which the selection and payment calls (F-19) use.
 */
export const GALLERY_COOKIE_PATHS = [
  "/gallery",
  "/es/gallery",
  "/api/gallery",
] as const;

type Reopenable = GalleryDocument & { readonly reopenedUntil?: string };

/**
 * When the gallery ends: `reopenedUntil` when it was reopened, else `closesAt`. The stored
 * document has no `reopenedUntil` yet (reopening is F-21); the field is read when present.
 */
export function galleryEndsAt(gallery: GalleryDocument): string {
  return (gallery as Reopenable).reopenedUntil ?? gallery.closesAt;
}

/**
 * A published gallery is open or closed by its dates and its booking's status. It is never
 * open once its photos are deleted or `deleteAfter` has passed, even if the job has not yet
 * closed the booking (F-21 AC-035).
 */
export function galleryIsOpen(
  gallery: GalleryDocument,
  booking: BookingDocument,
  now: Date,
): boolean {
  if (
    gallery.photosDeletedAt !== undefined ||
    now.getTime() >= Date.parse(gallery.deleteAfter)
  )
    return false;
  const { reopenedUntil } = gallery as Reopenable;
  const state = galleryVisibleState(
    {
      publishedAt: new Date(gallery.publishedAt),
      closesAt: new Date(gallery.closesAt),
      ...(reopenedUntil === undefined
        ? {}
        : { reopenedUntil: new Date(reopenedUntil) }),
    },
    booking,
    now,
  );
  return state.ok && state.value === "open";
}

const unknownLink = { kind: "unknown_link" } as const;
const unavailable = { kind: "unavailable" } as const;

/** Opens a gallery with the typed password at `context.now`. Never throws. */
export async function openGallery(
  token: string,
  password: string,
  context: OpenGalleryContext,
): Promise<OpenGalleryResult> {
  const { repositories, guard, now } = context;
  try {
    const secret = linkSecretOf(context);
    if (secret === undefined) return unavailable;
    const address =
      context.address === undefined ||
      context.address === "" ||
      context.address === NO_ADDRESS
        ? undefined
        : context.address;

    const decision = guard.check(token, address);
    if (!decision.allowed)
      return { kind: "refused", retryAfterSeconds: decision.retryAfterSeconds };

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
    if (gallery === null || document === null) {
      guard.recordWrong(token, address);
      return unknownLink;
    }

    if (!galleryIsOpen(gallery, document, now))
      return (
        (await closedPageOf(
          gallery,
          document,
          galleryEndsAt(gallery),
          repositories,
          now,
          context.gateway?.configured === true,
        )) ?? unavailable
      );

    if (!verifySecret(normalisePassword(password), gallery.passwordHash)) {
      guard.recordWrong(token, address);
      return { kind: "wrong_password", triesLeft: guard.triesLeft(token) };
    }
    const cookies = GALLERY_COOKIE_PATHS.map((path) =>
      signUnlock(
        {
          bookingId: gallery.bookingId,
          passwordVersion: gallery.passwordVersion,
          closesAt: new Date(galleryEndsAt(gallery)),
          path,
        },
        secret,
        now,
      ),
    ).filter((cookie) => cookie !== undefined);
    if (cookies.length !== GALLERY_COOKIE_PATHS.length)
      return (
        (await closedPageOf(
          gallery,
          document,
          galleryEndsAt(gallery),
          repositories,
          now,
          context.gateway?.configured === true,
        )) ?? unavailable
      );
    guard.clearLink(token);
    return { kind: "opened", cookies };
  } catch {
    return unavailable;
  }
}
