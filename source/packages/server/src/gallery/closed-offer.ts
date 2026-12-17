import {
  canRestore,
  restoringFee,
  type BookingDocument,
  type GalleryDocument,
  type PricingSettings,
} from "@wcs/core";
import type { Repositories } from "../repositories/types.js";
import { formatStudioDate } from "./publish.js";

// What the closed page says about restoring (F-21 AC-008 to AC-010). It lives apart from
// `open.ts` and `restore.ts`, which both use it, so the modules do not import each other in
// a circle. The fee is read from the pricing settings through `core`, never from a request.

/** The gallery's dates in the shape `core` reads for restoring. */
export function restorableDatesOf(gallery: GalleryDocument) {
  return {
    publishedAt: new Date(gallery.publishedAt),
    closesAt: new Date(gallery.closesAt),
    deleteAfter: new Date(gallery.deleteAfter),
    ...(gallery.reopenedUntil === undefined
      ? {}
      : { reopenedUntil: new Date(gallery.reopenedUntil) }),
    ...(gallery.photosDeletedAt === undefined
      ? {}
      : { photosDeletedAt: new Date(gallery.photosDeletedAt) }),
  };
}

/** What the closed page shows about restoring. */
export type RestoringOffer =
  /** The photos are no longer stored: no fee, no Pay button. */
  | { readonly photosStored: false }
  | {
      readonly photosStored: true;
      /** Integer cents, from the studio setting. */
      readonly feeCents: number;
      /** How many days the gallery reopens for. */
      readonly reopenDays: number;
      /** The end of the storage period, in the studio's zone and the booking's language. */
      readonly storedUntilOn: string;
      /** False when payments are not set up, or the gallery is not closed yet (the job has not run). */
      readonly canPay: boolean;
    };

type OfferSettings = Pick<PricingSettings, "restoringFeeCents" | "reopenDays">;

/** The offer for a gallery that is closed by its dates, at `now`; `undefined` if the fee is invalid. */
export function restoringOffer(
  gallery: GalleryDocument,
  booking: BookingDocument,
  settings: OfferSettings,
  now: Date,
  paymentsConfigured: boolean,
): RestoringOffer | undefined {
  const dates = restorableDatesOf(gallery);
  const stored =
    booking.status !== "expired" &&
    gallery.photosDeletedAt === undefined &&
    now.getTime() < dates.deleteAfter.getTime();
  if (!stored) return { photosStored: false };
  // Closed by its dates but not yet by the job: the fee is the same, Pay waits for the job.
  const fee = restoringFee(dates, "closed", settings, now);
  if (!fee.ok) return undefined;
  const closed = canRestore(dates, booking.status, now);
  return {
    photosStored: true,
    feeCents: fee.value,
    reopenDays: settings.reopenDays,
    storedUntilOn: formatStudioDate(gallery.deleteAfter, booking.language),
    canPay: paymentsConfigured && closed.ok && closed.value,
  };
}

/** The closed answer of the open and view calls: the language, the end date and the offer. */
export interface ClosedPage {
  readonly kind: "closed";
  readonly language: "en" | "es";
  readonly closesAt: string;
  readonly restoring: RestoringOffer;
}

/** The closed answer for a gallery; `undefined` when the settings cannot be read. */
export async function closedPageOf(
  gallery: GalleryDocument,
  booking: BookingDocument,
  closesAt: string,
  repositories: Repositories,
  now: Date,
  paymentsConfigured: boolean,
): Promise<ClosedPage | undefined> {
  const settings = await repositories.pricingSettings.get();
  if (!settings.ok || settings.value === null) return undefined;
  const restoring = restoringOffer(
    gallery,
    booking,
    settings.value,
    now,
    paymentsConfigured,
  );
  return restoring === undefined
    ? undefined
    : { kind: "closed", language: booking.language, closesAt, restoring };
}
