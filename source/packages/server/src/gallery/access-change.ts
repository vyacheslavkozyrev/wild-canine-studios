import { randomBytes } from "node:crypto";
import {
  normalisePassword,
  passwordFromBytes,
  type GalleryDocument,
  type GalleryEmailStatus,
  type GalleryHistoryKind,
} from "@wcs/core";
import type { EmailService } from "../email/send.js";
import type { Repositories } from "../repositories/types.js";
import type { GalleryAttemptGuard } from "./attempt-guard.js";
import { formatStudioDate, galleryLink, linkSecretOf } from "./publish.js";
import { deriveLinkToken, hashSecret, verifySecret } from "./secrets.js";

// Sending the link again, changing the password and sending again after a failed email
// (F-18 AC-035 to AC-041). The routes that call these admit only the signed-in admin. The
// link token is derived from the booking id and `GALLERY_COOKIE_SECRET` and checked against
// the stored hash (a rotated secret answers `wrong_link`); where the email carries the
// password, the caller passes the one it still holds. Nothing here logs and no result carries
// a hash; history entries hold who, what and when only.

const SALT_BYTES = 16;

export type AccessChangeError =
  | { readonly code: "not_found" }
  | { readonly code: "not_published" }
  | { readonly code: "closed" }
  | { readonly code: "wrong_link" }
  | { readonly code: "not_configured" }
  /** The password is no longer held: the photographer changes it again. */
  | { readonly code: "password_not_held" }
  | { readonly code: "conflict" }
  | { readonly code: "unavailable" };

export interface AccessChangeValue {
  readonly email: GalleryEmailStatus;
  /** The new password, only from `changeGalleryPassword`; shown once. */
  readonly password?: string | undefined;
}

export type AccessChangeResult =
  | { readonly ok: true; readonly value: AccessChangeValue }
  | { readonly ok: false; readonly error: AccessChangeError };

export interface AccessChangeContext {
  readonly repositories: Repositories;
  readonly email: Pick<EmailService, "sendEmail">;
  readonly now: Date;
  /** Who acts, for the gallery's history. */
  readonly by: string;
  /** The secret the link token is derived from; defaults to `GALLERY_COOKIE_SECRET`. */
  readonly linkSecret?: string | undefined;
  readonly siteUrl?: string | undefined;
  /** Cleared of the link's wrong tries when the password changes. */
  readonly guard?: Pick<GalleryAttemptGuard, "clearLink"> | undefined;
  readonly randomBytes?: ((size: number) => Uint8Array) | undefined;
}

const fail = (error: AccessChangeError) => ({ ok: false, error }) as const;
const unavailable = fail({ code: "unavailable" });

interface Loaded {
  readonly token: string;
  readonly gallery: GalleryDocument;
  readonly language: "en" | "es";
  readonly clientName: string;
  readonly clientEmail: string;
  readonly petName: string | undefined;
  readonly siteUrl: string;
}

type LoadContext = Pick<
  AccessChangeContext,
  "repositories" | "now" | "siteUrl" | "linkSecret"
>;

async function load(
  bookingId: string,
  context: LoadContext,
): Promise<Loaded | AccessChangeResult> {
  const { repositories, now } = context;
  const secret = linkSecretOf(context);
  if (secret === undefined) return fail({ code: "not_configured" });
  const booking = await repositories.bookings.get(bookingId);
  if (!booking.ok) return unavailable;
  if (booking.value === null) return fail({ code: "not_found" });
  const found = await repositories.galleries.getByBooking(bookingId);
  if (!found.ok) return unavailable;
  const gallery = found.value;
  if (gallery === null || booking.value.status !== "gallery_open")
    return fail({ code: "not_published" });
  if (new Date(gallery.closesAt).getTime() <= now.getTime())
    return fail({ code: "closed" });
  const token = deriveLinkToken(bookingId, secret);
  if (!verifySecret(token, gallery.linkTokenHash))
    return fail({ code: "wrong_link" });
  const studio = await repositories.studioSettings.get();
  const siteUrl =
    context.siteUrl ?? (studio.ok ? studio.value?.siteUrl : undefined);
  if (siteUrl === undefined) return unavailable;
  const document = booking.value;
  return {
    token,
    gallery,
    language: document.language,
    clientName: document.client.name,
    clientEmail: document.client.email,
    petName: document.pets[0]?.name,
    siteUrl,
  };
}

const isResult = (
  value: Loaded | AccessChangeResult,
): value is AccessChangeResult => "ok" in value;

async function sendAndRecord(
  loaded: Loaded,
  stored: GalleryDocument,
  context: AccessChangeContext,
  password: string | undefined,
): Promise<GalleryEmailStatus> {
  const data = {
    clientName: loaded.clientName,
    ...(loaded.petName !== undefined && { petName: loaded.petName }),
    galleryLink: galleryLink(loaded.siteUrl, loaded.language, loaded.token),
    closesOn: formatStudioDate(stored.closesAt, loaded.language),
  };
  const sent = await context.email.sendEmail(
    password === undefined
      ? {
          key: "gallery-access-resent",
          language: loaded.language,
          to: loaded.clientEmail,
          data,
        }
      : {
          key: "gallery-published",
          language: loaded.language,
          to: loaded.clientEmail,
          data: { ...data, password },
        },
  );
  const email: GalleryEmailStatus = sent.ok
    ? { state: "sent", sentAt: context.now.toISOString() }
    : { state: "failed", reason: sent.reason };
  // The status write may fail; the change itself stands.
  await context.repositories.galleries.put(
    { ...stored, email, version: stored.version + 1 },
    stored.version,
  );
  return email;
}

function withHistory(
  gallery: GalleryDocument,
  kind: GalleryHistoryKind,
  context: AccessChangeContext,
): GalleryDocument {
  const at = context.now.toISOString();
  return {
    ...gallery,
    history: [...gallery.history, { kind, by: context.by, at }],
    updatedAt: at,
    version: gallery.version + 1,
  };
}

/**
 * Mails the link again (`gallery-access-resent`): the password is not touched and the email
 * says it is the one from the first email. Refused unless the gallery is published and open.
 * Never throws.
 */
export async function resendGalleryLink(
  bookingId: string,
  context: AccessChangeContext,
): Promise<AccessChangeResult> {
  try {
    const loaded = await load(bookingId, context);
    if (isResult(loaded)) return loaded;
    const next = withHistory(loaded.gallery, "link_resent", context);
    const stored = await context.repositories.galleries.put(
      next,
      loaded.gallery.version,
    );
    if (!stored.ok)
      return stored.error.code === "conflict"
        ? fail({ code: "conflict" })
        : unavailable;
    const email = await sendAndRecord(loaded, next, context, undefined);
    return { ok: true, value: { email } };
  } catch {
    return unavailable;
  }
}

/**
 * Makes a new password: stores its hash and a higher version (every cookie of the old one
 * stops working), clears the link's wrong tries, and mails the link with the new password.
 * A failed email leaves the password changed. Never throws.
 */
export async function changeGalleryPassword(
  bookingId: string,
  context: AccessChangeContext,
): Promise<AccessChangeResult> {
  try {
    const loaded = await load(bookingId, context);
    if (isResult(loaded)) return loaded;
    const random = context.randomBytes ?? ((size) => randomBytes(size));
    const generated = passwordFromBytes(random(8));
    if (!generated.ok) return unavailable;
    const password = generated.value;
    const next: GalleryDocument = {
      ...withHistory(loaded.gallery, "password_changed", context),
      passwordHash: hashSecret(normalisePassword(password), random(SALT_BYTES)),
      passwordVersion: loaded.gallery.passwordVersion + 1,
      email: { state: "pending" },
    };
    const stored = await context.repositories.galleries.put(
      next,
      loaded.gallery.version,
    );
    if (!stored.ok)
      return stored.error.code === "conflict"
        ? fail({ code: "conflict" })
        : unavailable;
    context.guard?.clearLink(loaded.token);
    const email = await sendAndRecord(loaded, next, context, password);
    return { ok: true, value: { email, password } };
  } catch {
    return unavailable;
  }
}

/**
 * Sends again after a failed email. When the last action was a link-only send, only the link
 * goes. Otherwise the email carries the password, so `password` must be the one the page
 * still holds and must match the stored hash; if not, the answer is `password_not_held` and
 * the photographer changes the password again. Never throws.
 */
export async function resendAfterFailure(
  bookingId: string,
  context: AccessChangeContext & { readonly password?: string | undefined },
): Promise<AccessChangeResult> {
  try {
    const loaded = await load(bookingId, context);
    if (isResult(loaded)) return loaded;
    const { gallery } = loaded;
    const linkOnly = gallery.history.at(-1)?.kind === "link_resent";
    if (!linkOnly) {
      const held = context.password;
      if (
        held === undefined ||
        !verifySecret(normalisePassword(held), gallery.passwordHash)
      )
        return fail({ code: "password_not_held" });
    }
    const email = await sendAndRecord(
      loaded,
      gallery,
      context,
      linkOnly ? undefined : context.password,
    );
    return { ok: true, value: { email } };
  } catch {
    return unavailable;
  }
}

/**
 * The full link of a published, open gallery, for the admin page. The token is derived, so it
 * is the same link every time; a secret that no longer matches the stored hash answers
 * `wrong_link`. Never throws.
 */
export async function galleryLinkFor(
  bookingId: string,
  context: LoadContext,
): Promise<
  | { readonly ok: true; readonly value: { readonly link: string } }
  | { readonly ok: false; readonly error: AccessChangeError }
> {
  try {
    const loaded = await load(bookingId, context);
    if (isResult(loaded)) {
      return loaded.ok ? unavailable : loaded;
    }
    return {
      ok: true,
      value: {
        link: galleryLink(loaded.siteUrl, loaded.language, loaded.token),
      },
    };
  } catch {
    return unavailable;
  }
}
