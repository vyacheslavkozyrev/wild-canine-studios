import { isTime } from "./booking-transitions.js";
import type { Booking, Instant, SessionGallery } from "./entities.js";
import { isGalleryOpen } from "./gallery.js";
import { err, ok, type Result } from "./result.js";

/** 32 characters (a byte maps to one without bias): no `0 O 1 l I`, upper case (F-18 D1). */
export const GALLERY_PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const GALLERY_PASSWORD_LENGTH = 8;

/** How long an unlocked session lasts (F-18 D6). */
export const GALLERY_COOKIE_HOURS = 12;

export type GalleryVisibleState = "not_published" | "open" | "closed";

/** The password from random bytes the caller passes in; `core` reads no randomness (F-18 AC-006). */
export function passwordFromBytes(bytes: Uint8Array): Result<string> {
  if (bytes.length < GALLERY_PASSWORD_LENGTH)
    return err("too_small", ["bytes"]);
  let password = "";
  for (let i = 0; i < GALLERY_PASSWORD_LENGTH; i += 1) {
    const index = (bytes[i] ?? 0) % GALLERY_PASSWORD_ALPHABET.length;
    password += GALLERY_PASSWORD_ALPHABET.charAt(index);
  }
  return ok(password);
}

/** What a typed password is compared as: surrounding spaces and case ignored (F-18 D1). */
export function normalisePassword(text: string): string {
  return text.trim().toUpperCase();
}

/** Not published, open, or closed (published but not open: past its date or its booking closed). */
export function galleryVisibleState(
  gallery:
    | Pick<SessionGallery, "publishedAt" | "closesAt" | "reopenedUntil">
    | undefined,
  booking: Pick<Booking, "status">,
  now: Instant,
): Result<GalleryVisibleState> {
  if (!gallery?.publishedAt) return ok("not_published");
  const open = isGalleryOpen(gallery, booking.status, now);
  if (!open.ok) return open;
  return ok(open.value ? "open" : "closed");
}

/** 12 hours from `now`, never past `closesAt` (F-18 AC-015). */
export function cookieExpiry(now: Instant, closesAt: Instant): Result<Instant> {
  if (!isTime(now)) return err("invalid_time", ["now"]);
  if (!isTime(closesAt)) return err("invalid_time", ["closesAt"]);
  if (closesAt.getTime() <= now.getTime())
    return err("time_in_past", ["closesAt"]);
  const limit = now.getTime() + GALLERY_COOKIE_HOURS * 3_600_000;
  return ok(new Date(Math.min(limit, closesAt.getTime())));
}
