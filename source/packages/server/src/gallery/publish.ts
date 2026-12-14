import { randomBytes } from "node:crypto";
import {
  canPublishGallery,
  changeBooking,
  galleryDocumentId,
  isStaleUpload,
  normalisePassword,
  passwordFromBytes,
  photoCounts,
  publishGallery as galleryDates,
  type DomainError,
  type GalleryDocument,
  type GalleryEmailStatus,
  type PublishBlock,
} from "@wcs/core";
import type { EmailService } from "../email/send.js";
import { bookingEntity } from "../payments/booking-entity.js";
import { allPhotos } from "../photos/all-photos.js";
import type { Repositories } from "../repositories/types.js";
import { deriveLinkToken, hashSecret } from "./secrets.js";

// Publishing a gallery (F-18 AC-001, AC-002, AC-004 to AC-006, AC-008, AC-009,
// AC-041). The route that calls it admits only the signed-in admin. The booking
// moves to `gallery_open` in one conditional write (so a double click publishes
// once), then the gallery document with the hashes is stored, then the email
// goes out and its status is recorded. Nothing here logs and no error carries
// a value: the link token (derived from the booking id and the
// secret, stored only as a hash) and the password reach only the returned value
// and the email.

const SALT_BYTES = 16;
const ZONE = "America/Chicago";
const LOCALES = { en: "en-US", es: "es-US" } as const;

export type PublishError =
  | DomainError
  | { readonly code: "not_found" }
  | { readonly code: "already_published" }
  | { readonly code: "not_publishable"; readonly block: PublishBlock }
  | { readonly code: "not_configured" }
  | { readonly code: "unavailable" };

/** What the page shows once, right after publishing. */
export interface PublishedGallery {
  /** The link the client opens; holds the secret token. */
  readonly link: string;
  /** The generated password, shown once and never stored in the clear. */
  readonly password: string;
  readonly closesAt: string;
  readonly email: GalleryEmailStatus;
}

export type PublishResult =
  | { readonly ok: true; readonly value: PublishedGallery }
  | { readonly ok: false; readonly error: PublishError };

export interface PublishContext {
  readonly repositories: Repositories;
  readonly email: Pick<EmailService, "sendEmail">;
  readonly now: Date;
  /** Who publishes, for the gallery's history. */
  readonly by: string;
  /** The origin the link starts with: `SITE_URL`, else the studio settings' site URL. */
  readonly siteUrl?: string | undefined;
  /**
   * The secret the link token is derived from; defaults to `GALLERY_COOKIE_SECRET`.
   * Without it nothing is published (`not_configured`).
   */
  readonly linkSecret?: string | undefined;
  /** The random source; defaults to the system's. Injected by tests. */
  readonly randomBytes?: ((size: number) => Uint8Array) | undefined;
}

/** The secret of the link token: the context's, else the environment's; empty counts as missing. */
export function linkSecretOf(context: {
  readonly linkSecret?: string | undefined;
}): string | undefined {
  const secret = context.linkSecret ?? process.env["GALLERY_COOKIE_SECRET"];
  return secret === undefined || secret === "" ? undefined : secret;
}

/** The page the client opens; the Spanish site has its own path. */
export function galleryLink(
  siteUrl: string,
  language: "en" | "es",
  token: string,
): string {
  const base = siteUrl.replace(/\/+$/, "");
  return `${base}${language === "es" ? "/es" : ""}/gallery/${token}`;
}

/** A date in the studio's zone, in the booking's language. */
export function formatStudioDate(
  instant: string,
  language: "en" | "es",
): string {
  return new Intl.DateTimeFormat(LOCALES[language], {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: ZONE,
  }).format(new Date(instant));
}

const fail = (error: PublishError) => ({ ok: false, error }) as const;
const unavailable = fail({ code: "unavailable" });

/**
 * Publishes the gallery of a booking at `context.now`. A second call answers
 * `already_published` and changes nothing. A refused step stores nothing. A
 * failed email leaves the gallery published with the status `failed`. Never throws.
 */
export async function publishBookingGallery(
  bookingId: string,
  context: PublishContext,
): Promise<PublishResult> {
  const { repositories, now } = context;
  const random = context.randomBytes ?? ((size) => randomBytes(size));
  try {
    const secret = linkSecretOf(context);
    if (secret === undefined) return fail({ code: "not_configured" });
    const found = await repositories.bookings.get(bookingId);
    if (!found.ok) return unavailable;
    const document = found.value;
    if (document === null) return fail({ code: "not_found" });

    const existing = await repositories.galleries.getByBooking(bookingId);
    if (!existing.ok) return unavailable;
    if (existing.value !== null) return fail({ code: "already_published" });

    const photos = await allPhotos(bookingId, repositories);
    if (photos === undefined) return unavailable;
    const counts = photoCounts(
      photos.map((p) =>
        isStaleUpload(p, now) ? { state: "failed" as const } : p,
      ),
    );
    const decision = canPublishGallery(document.status, counts);
    if (!decision.ok) {
      return decision.block.reason === "not_in_editing" &&
        document.status === "gallery_open"
        ? fail({ code: "already_published" })
        : fail({ code: "not_publishable", block: decision.block });
    }

    const [settings, studio] = await Promise.all([
      repositories.pricingSettings.get(),
      repositories.studioSettings.get(),
    ]);
    const siteUrl =
      context.siteUrl ?? (studio.ok ? studio.value?.siteUrl : undefined);
    if (!settings.ok || settings.value === null) return unavailable;
    if (siteUrl === undefined) return unavailable;

    const dates = galleryDates(now, settings.value);
    if (!dates.ok) return dates;
    const changed = changeBooking({
      booking: bookingEntity(document),
      event: "publish",
      actor: "photographer",
      now,
    });
    if (!changed.ok) return changed;

    const token = deriveLinkToken(bookingId, secret);
    const generated = passwordFromBytes(random(8));
    if (!generated.ok) return unavailable;
    const password = generated.value;

    const at = now.toISOString();
    const gallery: GalleryDocument = {
      id: galleryDocumentId(bookingId),
      type: "gallery",
      bookingId,
      linkTokenHash: hashSecret(token),
      passwordHash: hashSecret(normalisePassword(password), random(SALT_BYTES)),
      passwordVersion: 1,
      publishedAt: dates.value.publishedAt.toISOString(),
      closesAt: dates.value.closesAt.toISOString(),
      deleteAfter: dates.value.deleteAfter.toISOString(),
      email: { state: "pending" },
      history: [{ kind: "published", by: context.by, at }],
      updatedAt: at,
      version: 1,
    };

    const moved = await repositories.bookings.putIfStatus(
      { ...document, status: changed.value.booking.status, updatedAt: at },
      document.status,
    );
    if (!moved.ok) {
      return moved.error.code === "conflict"
        ? fail({ code: "already_published" })
        : unavailable;
    }
    const stored = await repositories.galleries.put(gallery, null);
    if (!stored.ok) {
      // Put the booking back so a refused step leaves nothing changed (AC-004).
      await repositories.bookings.putIfStatus(document, moved.value.status);
      return stored.error.code === "conflict"
        ? fail({ code: "already_published" })
        : unavailable;
    }

    const link = galleryLink(siteUrl, document.language, token);
    const petName = document.pets[0]?.name;
    const sent = await context.email.sendEmail({
      key: "gallery-published",
      language: document.language,
      to: document.client.email,
      data: {
        clientName: document.client.name,
        ...(petName !== undefined && { petName }),
        galleryLink: link,
        closesOn: formatStudioDate(gallery.closesAt, document.language),
        password,
      },
    });
    const email: GalleryEmailStatus = sent.ok
      ? { state: "sent", sentAt: now.toISOString() }
      : { state: "failed", reason: sent.reason };
    // The status write may fail; the gallery stays published with `pending`.
    await repositories.galleries.put(
      { ...gallery, email, version: gallery.version + 1 },
      gallery.version,
    );
    return {
      ok: true,
      value: { link, password, closesAt: gallery.closesAt, email },
    };
  } catch {
    return unavailable;
  }
}
