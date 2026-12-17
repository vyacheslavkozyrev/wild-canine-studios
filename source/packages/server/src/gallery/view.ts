import {
  STRIPE_MIN_CHARGE_CENTS,
  canDownload,
  deliveredPhotoIds,
  orderZipState,
  type ZipFailureReason,
  type ZipState,
  computeOrderTotals,
  orderLines,
  payableBalance,
  previewBlobName,
  selectionCounts,
  selectionRequirement,
  type BookingDocument,
  type OrderDocument,
  type OrderLine,
  type OrderTotals,
} from "@wcs/core";
import { galleryDatesOf } from "../delivery/download.js";
import type { PaymentGateway } from "../payments/gateway.js";
import type { PreviewStore } from "../photos/preview-store.js";
import { allPhotos } from "../photos/all-photos.js";
import type { Repositories } from "../repositories/types.js";
import { closedPageOf, type ClosedPage } from "./closed-offer.js";
import { galleryEndsAt, galleryIsOpen } from "./open.js";
import { formatStudioDate, linkSecretOf } from "./publish.js";
import { hashSecret } from "./secrets.js";
import { readUnlock } from "./unlock-cookie.js";

// What the client sees once the gallery is unlocked (F-18 AC-016, AC-026, AC-027, AC-029,
// AC-030, AC-033). The page reads this directly; it never reads a repository. Terms come from
// the booking's own copy, never the live catalog. Only `ready` photos are listed, oldest
// upload first, each with a read link for its preview that lives at most an hour. An original
// is never linked. Nothing here logs.

/** The most photos one page lists (a gallery of 200 fits in one page). */
export const MAX_GALLERY_PAGE_SIZE = 200;

export interface GalleryPhoto {
  readonly id: string;
  /** A short-lived read link for the watermarked preview; absent if none could be issued. */
  readonly previewUrl?: string;
  /** The preview's size, so the page reserves a box before the image loads. */
  readonly width?: number;
  readonly height?: number;
  /** Whether the client has chosen this photo (F-19 AC-001). */
  readonly selected: boolean;
}

/**
 * What the Pay button can do (F-19 AC-012, D5): `pay` opens Checkout, `confirm` is a balance
 * of $0, `too_small` is under Stripe's minimum, `not_set_up` is an unconfigured gateway.
 */
export type PayableState = "pay" | "confirm" | "too_small" | "not_set_up";

/** The selection, the summary and the order state of the page (F-19). */
export interface GallerySelectionView {
  /** The chosen photos that are still ready, in the order chosen. */
  readonly chosenPhotoIds: readonly string[];
  readonly selectedCount: number;
  /** The service's included count (the "choose up to N"). */
  readonly includedCount: number;
  /** Chosen photos above the included count. */
  readonly extraCount: number;
  /** The price of each extra photo, from the booking's terms (AC-008). */
  readonly extraPhotoCents: number;
  /** How many more photos are needed before paying; 0 when allowed (AC-012). */
  readonly missing: number;
  /** The summary lines; the frozen ones once the order is frozen (AC-009, AC-014). */
  readonly lines: readonly OrderLine[];
  readonly totals: OrderTotals;
  readonly payable: PayableState;
  /** The balance in cents when `payable` is `too_small`. */
  readonly balanceCents: number;
  /** The order's state, read for the return from Checkout (AC-016, AC-032). */
  readonly orderStatus: OrderDocument["status"];
  /**
   * An earlier Checkout Session is void: the selection changed after Pay, or the session ran
   * out before it was paid (F-19 AC-020, AC-022). Never true for a paid order.
   */
  readonly sessionVoid: boolean;
}

/**
 * What the client may download (F-20). Never a link: a download is asked for by photo id and
 * the answer is a short-lived link from `downloadPhoto` or `downloadZip` (AC-020).
 */
export interface GalleryDeliveryView {
  /** The order is paid and the gallery is open: downloads are allowed (AC-001, AC-006). */
  readonly delivered: boolean;
  /** The delivered photos that are ready; empty until the order is paid (AC-033). */
  readonly deliveredPhotoIds: readonly string[];
  readonly deliveredCount: number;
  readonly zipState: ZipState;
  readonly zipReason?: ZipFailureReason;
  /** The finished zip's size in bytes, when known. */
  readonly zipSizeBytes?: number;
}

export interface GalleryPageView {
  readonly firstName: string;
  readonly petName?: string;
  readonly serviceName: string;
  /** How many photos the service includes ("choose up to N"). */
  readonly photoCount: number;
  readonly language: "en" | "es";
  readonly closesAt: string;
  /** The close date in America/Chicago, in the client's language. */
  readonly closesOn: string;
  readonly photos: readonly GalleryPhoto[];
  readonly total: number;
  readonly selection: GallerySelectionView;
  readonly delivery: GalleryDeliveryView;
  readonly page: { readonly offset: number; readonly limit: number };
}

export type GalleryViewResult =
  | { readonly kind: "gallery"; readonly value: GalleryPageView }
  /** No valid unlock: show the password form. */
  | { readonly kind: "locked" }
  | { readonly kind: "unknown_link" }
  | ClosedPage
  | { readonly kind: "unavailable" };

export interface GalleryViewContext {
  readonly repositories: Repositories;
  readonly previews: Pick<PreviewStore, "issueReadUrl">;
  /** The secret the cookie is signed with; defaults to `GALLERY_COOKIE_SECRET`. */
  readonly linkSecret?: string | undefined;
  /** The payment gateway; without one the payable state is `not_set_up`. */
  readonly gateway?: Pick<PaymentGateway, "configured"> | undefined;
}

const unavailable = { kind: "unavailable" } as const;

/** The deposit the client paid; 0 for a booking with no deposit payment. */
async function depositPaid(
  document: BookingDocument,
  repositories: Repositories,
): Promise<number | undefined> {
  if (document.depositPaymentId === undefined) return 0;
  const found = await repositories.payments.get(document.depositPaymentId);
  if (!found.ok || found.value === null) return undefined;
  return found.value.amountCents;
}

/** An earlier session is void: voided by a change, or an unpaid session past its expiry. */
function sessionIsVoid(order: OrderDocument | null, now: Date): boolean {
  if (order === null) return false;
  if (order.status === "selecting") return order.voided !== undefined;
  if (order.status !== "awaiting_payment") return false;
  return (
    order.checkoutExpiresAt !== undefined &&
    Date.parse(order.checkoutExpiresAt) <= now.getTime()
  );
}

/** The selection and the summary: totals from `core` and the booking's terms, frozen ones once frozen. */
async function selectionOf(
  document: BookingDocument,
  order: OrderDocument | null,
  chosen: readonly string[],
  readyCount: number,
  repositories: Repositories,
  gateway: GalleryViewContext["gateway"],
  now: Date,
): Promise<GallerySelectionView | undefined> {
  const { terms } = document;
  const referred = document.referral !== undefined;
  const frozen = order?.status === "selecting" ? undefined : order?.frozen;
  const selectedCount = frozen?.photoIds.length ?? chosen.length;
  let totals = frozen?.totals;
  if (totals === undefined) {
    const deposit = await depositPaid(document, repositories);
    if (deposit === undefined) return undefined;
    const computed = computeOrderTotals({
      terms,
      referred,
      selectedPhotoCount: selectedCount,
      depositPaidCents: deposit,
    });
    if (!computed.ok) return undefined;
    totals = computed.value;
  }
  const counts = selectionCounts(terms, selectedCount);
  const lines = orderLines(terms, totals, referred, selectedCount);
  const needed = selectionRequirement(terms.photoCount, readyCount);
  const payable = payableBalance(totals, STRIPE_MIN_CHARGE_CENTS);
  if (!counts.ok || !lines.ok || !needed.ok || !payable.ok) return undefined;
  return {
    chosenPhotoIds: frozen?.photoIds ?? chosen,
    selectedCount,
    includedCount: terms.photoCount,
    extraCount: counts.value.extras,
    extraPhotoCents: terms.extraPhotoCents,
    missing: Math.max(0, needed.value - selectedCount),
    lines: lines.value,
    totals,
    payable:
      payable.value.kind === "pay" && gateway?.configured !== true
        ? "not_set_up"
        : payable.value.kind,
    balanceCents: totals.balanceCents,
    orderStatus: order?.status ?? "selecting",
    sessionVoid: sessionIsVoid(order, now),
  };
}

/** The delivery part of the page: delivered ids and the zip, only while downloads are allowed. */
function deliveryOf(
  order: OrderDocument | null,
  gallery: Parameters<typeof galleryDatesOf>[0],
  status: BookingDocument["status"],
  readyIds: ReadonlySet<string>,
  now: Date,
): GalleryDeliveryView {
  if (
    order === null ||
    canDownload(order, galleryDatesOf(gallery), status, now) !== "allowed"
  )
    return {
      delivered: false,
      deliveredPhotoIds: [],
      deliveredCount: 0,
      zipState: "none",
    };
  const ids = deliveredPhotoIds(order).filter((id) => readyIds.has(id));
  const zipState = orderZipState(order);
  const { zipReason, zipSizeBytes } = order.delivery ?? {};
  return {
    delivered: true,
    deliveredPhotoIds: ids,
    deliveredCount: ids.length,
    zipState,
    ...(zipState === "failed" && zipReason !== undefined ? { zipReason } : {}),
    ...(zipState === "ready" && zipSizeBytes !== undefined
      ? { zipSizeBytes }
      : {}),
  };
}

/** One page of the unlocked gallery at `now`. Never throws. */
export async function galleryView(
  token: string,
  cookie: string | undefined,
  page: { readonly offset: number; readonly limit: number },
  now: Date,
  context: GalleryViewContext,
): Promise<GalleryViewResult> {
  const { repositories, previews } = context;
  try {
    const secret = linkSecretOf(context);
    if (secret === undefined) return unavailable;
    const found = await repositories.galleries.getByLinkTokenHash(
      hashSecret(token),
    );
    if (!found.ok) return unavailable;
    const gallery = found.value;
    if (gallery === null) return { kind: "unknown_link" };
    const booking = await repositories.bookings.get(gallery.bookingId);
    if (!booking.ok) return unavailable;
    const document = booking.value;
    if (document === null) return { kind: "unknown_link" };

    // A closed gallery shows the notice even with a valid cookie (AC-016).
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

    const photos = await allPhotos(gallery.bookingId, repositories);
    if (photos === undefined) return unavailable;
    const ready = photos.filter((photo) => photo.state === "ready");
    const stored = await repositories.orders.getByBooking(gallery.bookingId);
    if (!stored.ok) return unavailable;
    const order = stored.value;
    const readyIds = new Set(ready.map((photo) => photo.id));
    const chosen = (order?.chosenPhotoIds ?? []).filter((id) =>
      readyIds.has(id),
    );
    const chosenSet = new Set(chosen);
    const selection = await selectionOf(
      document,
      order,
      chosen,
      ready.length,
      repositories,
      context.gateway,
      now,
    );
    if (selection === undefined) return unavailable;
    const offset = Number.isFinite(page.offset)
      ? Math.max(0, Math.floor(page.offset))
      : 0;
    const limit = Number.isFinite(page.limit)
      ? Math.min(MAX_GALLERY_PAGE_SIZE, Math.max(1, Math.floor(page.limit)))
      : MAX_GALLERY_PAGE_SIZE;
    const listed = await Promise.all(
      ready.slice(offset, offset + limit).map(async (photo) => {
        const link = await previews.issueReadUrl(
          previewBlobName(gallery.bookingId, photo.id),
          now,
        );
        return {
          id: photo.id,
          selected: chosenSet.has(photo.id),
          ...(link.ok ? { previewUrl: link.value } : {}),
          ...(photo.previewWidth === undefined
            ? {}
            : { width: photo.previewWidth }),
          ...(photo.previewHeight === undefined
            ? {}
            : { height: photo.previewHeight }),
        } satisfies GalleryPhoto;
      }),
    );

    const closesAt = galleryEndsAt(gallery);
    const petName = document.pets[0]?.name;
    return {
      kind: "gallery",
      value: {
        firstName: document.client.name.trim().split(/\s+/)[0] ?? "",
        ...(petName === undefined ? {} : { petName }),
        serviceName: document.terms.name[document.language],
        photoCount: document.terms.photoCount,
        language: document.language,
        closesAt,
        closesOn: formatStudioDate(closesAt, document.language),
        photos: listed,
        total: ready.length,
        selection,
        delivery: deliveryOf(order, gallery, document.status, readyIds, now),
        page: { offset, limit },
      },
    };
  } catch {
    return unavailable;
  }
}
