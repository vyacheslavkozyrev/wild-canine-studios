import { previewBlobName } from "@wcs/core";
import type { PreviewStore } from "../photos/preview-store.js";
import { allPhotos } from "../photos/all-photos.js";
import type { Repositories } from "../repositories/types.js";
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
  readonly page: { readonly offset: number; readonly limit: number };
}

export type GalleryViewResult =
  | { readonly kind: "gallery"; readonly value: GalleryPageView }
  /** No valid unlock: show the password form. */
  | { readonly kind: "locked" }
  | { readonly kind: "unknown_link" }
  | {
      readonly kind: "closed";
      readonly language: "en" | "es";
      readonly closesAt: string;
    }
  | { readonly kind: "unavailable" };

export interface GalleryViewContext {
  readonly repositories: Repositories;
  readonly previews: Pick<PreviewStore, "issueReadUrl">;
  /** The secret the cookie is signed with; defaults to `GALLERY_COOKIE_SECRET`. */
  readonly linkSecret?: string | undefined;
}

const unavailable = { kind: "unavailable" } as const;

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
      return {
        kind: "closed",
        language: document.language,
        closesAt: galleryEndsAt(gallery),
      };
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
        page: { offset, limit },
      },
    };
  } catch {
    return unavailable;
  }
}
