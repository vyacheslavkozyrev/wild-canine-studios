import { changeSelection, newOrder, type OrderDocument } from "@wcs/core";
import { galleryIsOpen } from "../gallery/open.js";
import { linkSecretOf } from "../gallery/publish.js";
import { hashSecret } from "../gallery/secrets.js";
import { readUnlock } from "../gallery/unlock-cookie.js";
import type { PaymentGateway } from "../payments/gateway.js";
import type { Repositories } from "../repositories/types.js";

// The client's selection of photos (F-19 AC-002 to AC-006, AC-022, AC-023, AC-025). The
// routes and the page call these; nobody else. A change needs the unlocked cookie and an
// open gallery, takes only `ready` photos of this gallery, is idempotent, and is refused once
// the order is paid. A change to an order awaiting payment voids its session through the
// gateway. Nothing here logs.

/** How many times a change is retried when another change wrote first (AC-004). */
const MAX_ATTEMPTS = 4;

export interface SelectionContext {
  readonly repositories: Repositories;
  readonly gateway: PaymentGateway;
  /** The secret the cookie is signed with; defaults to `GALLERY_COOKIE_SECRET`. */
  readonly linkSecret?: string | undefined;
}

export interface SelectionView {
  readonly photoIds: readonly string[];
  readonly status: OrderDocument["status"];
}

/** The booking and gallery a valid link, cookie and open gallery lead to. */
export type OpenAccess =
  | {
      readonly kind: "access";
      readonly bookingId: string;
      readonly galleryId: string;
    }
  | { readonly kind: "locked" }
  | { readonly kind: "unknown_link" }
  | { readonly kind: "closed" }
  | { readonly kind: "unavailable" };

/** Resolves the link and the cookie of an open gallery; never throws. */
export async function resolveOpenGallery(
  token: string,
  cookie: string | undefined,
  now: Date,
  context: Pick<SelectionContext, "repositories" | "linkSecret">,
): Promise<OpenAccess> {
  try {
    const secret = linkSecretOf(context);
    if (secret === undefined) return { kind: "unavailable" };
    const found = await context.repositories.galleries.getByLinkTokenHash(
      hashSecret(token),
    );
    if (!found.ok) return { kind: "unavailable" };
    const gallery = found.value;
    if (gallery === null) return { kind: "unknown_link" };
    const booking = await context.repositories.bookings.get(gallery.bookingId);
    if (!booking.ok) return { kind: "unavailable" };
    if (booking.value === null) return { kind: "unknown_link" };
    if (!galleryIsOpen(gallery, booking.value, now)) return { kind: "closed" };
    const unlocked = readUnlock(
      cookie,
      secret,
      {
        bookingId: gallery.bookingId,
        passwordVersion: gallery.passwordVersion,
      },
      now,
    );
    if (!unlocked) return { kind: "locked" };
    return {
      kind: "access",
      bookingId: gallery.bookingId,
      galleryId: gallery.id,
    };
  } catch {
    return { kind: "unavailable" };
  }
}

export type SetPhotoSelectedResult =
  | { readonly kind: "saved"; readonly selection: SelectionView }
  /** Not unlocked, or the cookie is missing or invalid. */
  | { readonly kind: "locked" }
  | { readonly kind: "unknown_link" }
  | { readonly kind: "closed" }
  /** A foreign, unknown or not-ready photo (AC-003). */
  | { readonly kind: "photo_not_found" }
  /** The order is paid: the selection is final (AC-025). */
  | { readonly kind: "order_paid" }
  | { readonly kind: "unavailable" };

const PHOTO_ID = /^[A-Za-z0-9_-]+$/;

/** Ticks or unticks one photo of the gallery of `token` at `now`. Never throws. */
export async function setPhotoSelected(
  token: string,
  cookie: string | undefined,
  photoId: string,
  selected: boolean,
  now: Date,
  context: SelectionContext,
): Promise<SetPhotoSelectedResult> {
  const { repositories, gateway } = context;
  try {
    const access = await resolveOpenGallery(token, cookie, now, context);
    if (access.kind !== "access") return access;
    const at = now.toISOString();

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const stored = await repositories.orders.getByBooking(access.bookingId);
      if (!stored.ok) return { kind: "unavailable" };
      const order =
        stored.value ??
        newOrder({
          bookingId: access.bookingId,
          galleryId: access.galleryId,
          now: at,
        });
      if (order.status === "paid") return { kind: "order_paid" };

      const chosen = order.chosenPhotoIds.includes(photoId);
      if (!(chosen && !selected)) {
        if (!PHOTO_ID.test(photoId)) return { kind: "photo_not_found" };
        const photo = await repositories.photos.get(photoId);
        if (!photo.ok) return { kind: "unavailable" };
        if (
          photo.value === null ||
          photo.value.bookingId !== access.bookingId ||
          photo.value.state !== "ready"
        )
          return { kind: "photo_not_found" };
      }

      const next = selected
        ? chosen
          ? order.chosenPhotoIds
          : [...order.chosenPhotoIds, photoId]
        : order.chosenPhotoIds.filter((id) => id !== photoId);
      const changed = changeSelection(order, { photoIds: next, now: at });
      if (!changed.ok) return { kind: "unavailable" };
      const result = changed.value;
      if (result.order === order && stored.value !== null)
        return { kind: "saved", selection: viewOf(order) };

      const written = await repositories.orders.put(
        { ...result.order, version: order.version + 1 },
        stored.value === null ? null : order.version,
      );
      if (!written.ok) {
        if (written.error.code === "conflict") continue;
        return { kind: "unavailable" };
      }
      if (result.voidedSessionId !== undefined) {
        // A failed expiry is not fatal: a payment of the voided session is still recognised.
        await gateway.expireCheckout(result.voidedSessionId);
      }
      return { kind: "saved", selection: viewOf(written.value) };
    }
    return { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

export type ReadSelectionResult =
  | { readonly kind: "selection"; readonly selection: SelectionView }
  | { readonly kind: "locked" }
  | { readonly kind: "unknown_link" }
  | { readonly kind: "closed" }
  | { readonly kind: "unavailable" };

/** The stored selection of the gallery of `token`; empty before the first tick (AC-002). */
export async function readSelection(
  token: string,
  cookie: string | undefined,
  now: Date,
  context: Pick<SelectionContext, "repositories" | "linkSecret">,
): Promise<ReadSelectionResult> {
  try {
    const access = await resolveOpenGallery(token, cookie, now, context);
    if (access.kind !== "access") return access;
    const stored = await context.repositories.orders.getByBooking(
      access.bookingId,
    );
    if (!stored.ok) return { kind: "unavailable" };
    return {
      kind: "selection",
      selection:
        stored.value === null
          ? { photoIds: [], status: "selecting" }
          : viewOf(stored.value),
    };
  } catch {
    return { kind: "unavailable" };
  }
}

function viewOf(order: OrderDocument): SelectionView {
  return { photoIds: [...order.chosenPhotoIds], status: order.status };
}
