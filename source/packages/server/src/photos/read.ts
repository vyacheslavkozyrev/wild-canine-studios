import {
  canPublishGallery,
  canUploadPhotos,
  deliveryDueDate,
  deliveryDueStatus,
  isStaleUpload,
  photoCounts,
  photoRetryAllowed,
  previewBlobName,
  publishGallery as galleryDates,
  type BookingDocument,
  type BookingStatus,
  type DeliveryDueStatus,
  type GalleryEmailStatus,
  type GalleryHistoryEntry,
  type PhotoCounts,
  type PhotoDocument,
  type PhotoFailureReason,
  type PhotoState,
  type PublishDecision,
} from "@wcs/core";
import { galleryLinkFor } from "../gallery/access-change.js";
import { bookingEntity } from "../payments/booking-entity.js";
import type { Repositories } from "../repositories/types.js";
import { allPhotos } from "./all-photos.js";
import type { PreviewStore } from "./preview-store.js";

// The admin read function of the Photos page (F-17 AC-001 to AC-004, AC-016,
// AC-030, AC-031, AC-034, AC-035). Only the admin page calls it. A row carries
// the file name as text to be shown escaped; a preview link is issued for a
// `ready` photo only and lives a few minutes. The original is never linked.
// Reasons are codes (a failure code, `upload_incomplete`, or the booking
// status); the web layer maps them to the texts of `admin.en.json`.
// Nothing here logs, and no error carries a name, a link or a value.

export const MAX_PHOTO_PAGE_SIZE = 100;
/** Why a photo is `failed`: a failure code, or a stale upload. */
export type PhotoRowReason = PhotoFailureReason | "upload_incomplete";

export interface PhotoRow {
  readonly id: string;
  readonly fileName: string;
  readonly sizeBytes: number;
  /** A stale upload reads as `failed`. */
  readonly state: PhotoState;
  readonly reason?: PhotoRowReason;
  readonly canRetry: boolean;
  /** A short-lived link, for a `ready` photo only. */
  readonly previewUrl?: string;
}

/** The booking line of the page, shown for every state of the booking. */
export interface SessionBookingHeader {
  readonly clientName: string;
  readonly serviceName: string;
  readonly photoCount: number;
  readonly deliveryDays: number;
  readonly status: BookingStatus;
  readonly agreedTime?: string;
}

/**
 * The gallery state of a published booking (F-18 AC-007, AC-010). It holds no hash and no
 * password: the password is shown once, from the response of publish or change. The link is
 * given only while the gallery is open and the link secret is set.
 */
export interface SessionGallery {
  readonly state: "open" | "closed";
  readonly publishedAt: string;
  readonly closesAt: string;
  readonly email: GalleryEmailStatus;
  readonly history: readonly GalleryHistoryEntry[];
  readonly link?: string;
}

/** What the publish confirmation names (F-18 AC-003): the close date and who is mailed. */
export interface PublishFacts {
  readonly clientEmail: string;
  readonly language: "en" | "es";
  readonly closesAt: string;
  readonly windowDays: number;
}

export interface SessionPhotos {
  readonly booking: SessionBookingHeader;
  readonly dueDate?: string;
  readonly due?: DeliveryDueStatus;
  readonly counts: PhotoCounts;
  readonly rows: readonly PhotoRow[];
  /** The gallery is published: the list is shown, with no upload and no Remove (AC-041). */
  readonly readOnly?: true;
  /** Whether Publish gallery is offered, and if not why (F-18 AC-001, AC-002); unpublished only. */
  readonly publish?: PublishDecision;
  /** The facts of the confirmation; present when publishing is allowed and the settings are read. */
  readonly publishFacts?: PublishFacts;
  /** Present once the gallery is published. */
  readonly gallery?: SessionGallery;
  readonly page: { readonly offset: number; readonly limit: number };
}

export type SessionPhotosResult =
  | { readonly kind: "photos"; readonly value: SessionPhotos }
  | {
      readonly kind: "unavailable";
      readonly reason: Exclude<BookingStatus, "gallery_open" | "delivered">;
      readonly booking: SessionBookingHeader;
    }
  | { readonly kind: "not_found" }
  | { readonly kind: "error" };

export interface PhotoReadContext {
  readonly repositories: Repositories;
  readonly previews: Pick<PreviewStore, "issueReadUrl">;
  readonly now: Date;
  /** For the gallery link; default to `GALLERY_COOKIE_SECRET` and the studio settings. */
  readonly linkSecret?: string | undefined;
  readonly siteUrl?: string | undefined;
}

const failed = { kind: "error" } as const;

function bookingHeader(document: BookingDocument): SessionBookingHeader {
  return {
    clientName: document.client.name,
    serviceName: document.terms.name.en,
    photoCount: document.terms.photoCount,
    deliveryDays: document.terms.deliveryDays,
    status: document.status,
    ...(document.agreedTime === undefined
      ? {}
      : { agreedTime: document.agreedTime }),
  };
}

/** One page of the Photos page of a booking, rows oldest upload first. Never throws. */
export async function sessionPhotos(
  bookingId: string,
  page: { readonly offset: number; readonly limit: number },
  context: PhotoReadContext,
): Promise<SessionPhotosResult> {
  try {
    const { repositories, previews, now } = context;
    const found = await repositories.bookings.get(bookingId);
    if (!found.ok) return failed;
    if (found.value === null) return { kind: "not_found" };
    const document = found.value;
    const bookingStatus = document.status;
    if (
      !canUploadPhotos(bookingStatus) &&
      bookingStatus !== "gallery_open" &&
      bookingStatus !== "delivered"
    ) {
      return {
        kind: "unavailable",
        reason: bookingStatus,
        booking: bookingHeader(document),
      };
    }

    const readOnly =
      bookingStatus === "gallery_open" || bookingStatus === "delivered";
    let holidayDate;
    if (document.holidaySlot && !readOnly) {
      const holiday = await repositories.holidayDates.get(
        document.holidaySlot.holidayDateId,
      );
      if (!holiday.ok) return failed;
      holidayDate = holiday.value ?? undefined;
    }
    const booking = bookingEntity(document);
    const due = deliveryDueDate(booking, holidayDate);
    const status =
      due.ok && !readOnly
        ? deliveryDueStatus(due.value, false, now)
        : undefined;

    const photos = await allPhotos(bookingId, repositories);
    if (photos === undefined) return failed;
    const stale = (photo: PhotoDocument) => isStaleUpload(photo, now);
    const counts = photoCounts(
      photos.map((p) => (stale(p) ? { state: "failed" as const } : p)),
    );

    const offset = Math.max(0, Math.floor(page.offset));
    const limit = Math.min(
      MAX_PHOTO_PAGE_SIZE,
      Math.max(1, Math.floor(page.limit)),
    );
    const rows: PhotoRow[] = [];
    for (const photo of photos.slice(offset, offset + limit)) {
      const isStale = stale(photo);
      const state: PhotoState = isStale ? "failed" : photo.state;
      const reason: PhotoRowReason | undefined = isStale
        ? "upload_incomplete"
        : photo.failureReason;
      let previewUrl: string | undefined;
      if (state === "ready") {
        const link = await previews.issueReadUrl(
          previewBlobName(bookingId, photo.id),
          now,
        );
        if (link.ok) previewUrl = link.value;
      }
      rows.push({
        id: photo.id,
        fileName: photo.fileName,
        sizeBytes: photo.sizeBytes,
        state,
        ...(reason === undefined ? {} : { reason }),
        canRetry: !isStale && photoRetryAllowed(photo),
        ...(previewUrl === undefined ? {} : { previewUrl }),
      });
    }

    let gallery: SessionGallery | undefined;
    if (readOnly) {
      const stored = await repositories.galleries.getByBooking(bookingId);
      if (!stored.ok) return failed;
      const doc = stored.value;
      if (doc !== null) {
        const open = new Date(doc.closesAt).getTime() > now.getTime();
        const link = open
          ? await galleryLinkFor(bookingId, {
              repositories,
              now,
              linkSecret: context.linkSecret,
              siteUrl: context.siteUrl,
            })
          : undefined;
        gallery = {
          state: open ? "open" : "closed",
          publishedAt: doc.publishedAt,
          closesAt: doc.closesAt,
          email: doc.email,
          history: doc.history,
          ...(link?.ok ? { link: link.value.link } : {}),
        };
      }
    }

    const decision = readOnly
      ? undefined
      : canPublishGallery(bookingStatus, counts);
    let publishFacts: PublishFacts | undefined;
    if (decision?.ok) {
      const settings = await repositories.pricingSettings.get();
      if (settings.ok && settings.value !== null) {
        const dates = galleryDates(now, settings.value);
        if (dates.ok) {
          publishFacts = {
            clientEmail: document.client.email,
            language: document.language,
            closesAt: dates.value.closesAt.toISOString(),
            windowDays: settings.value.galleryWindowDays,
          };
        }
      }
    }

    return {
      kind: "photos",
      value: {
        booking: bookingHeader(document),
        ...(due.ok && !readOnly ? { dueDate: due.value } : {}),
        ...(status?.ok ? { due: status.value } : {}),
        counts,
        rows,
        ...(readOnly ? { readOnly: true as const } : {}),
        ...(decision === undefined ? {} : { publish: decision }),
        ...(publishFacts === undefined ? {} : { publishFacts }),
        ...(gallery === undefined ? {} : { gallery }),
        page: { offset, limit },
      },
    };
  } catch {
    return failed;
  }
}
