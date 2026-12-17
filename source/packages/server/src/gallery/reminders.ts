import {
  remindersDue,
  type BookingDocument,
  type GalleryDocument,
  type GalleryReminder,
  type ReminderDue,
} from "@wcs/core";
import type { EmailService, SendEmailReason } from "../email/send.js";
import { formatDollars } from "../payments/approve.js";
import type { Repositories } from "../repositories/types.js";
import { formatStudioDate, galleryLink, linkSecretOf } from "./publish.js";
import { deriveLinkToken } from "./secrets.js";

// The reminder step of the daily gallery job (F-21 AC-039 to AC-044). `core`
// says which reminders are due (never one for a date already past, a sent one,
// an expired or cancelled booking). Each reminder is claimed on the gallery
// (state `sent`, conditional on the version) before the email goes out, so
// two overlapping runs send it once; a failed send rewrites the record as
// `failed` with a code, and the next run tries again while its time has not
// passed. One failure never stops the run. The emails hold the gallery link,
// never the password. The result and the log carry counts and booking ids only.

export type ReminderFailure = "not_configured" | "send_failed" | "text_missing";

export interface SendRemindersContext {
  readonly repositories: Repositories;
  readonly email: Pick<EmailService, "sendEmail">;
  readonly now: Date;
  /** The origin the links start with: `SITE_URL`, else the studio settings' site URL. */
  readonly siteUrl?: string | undefined;
  /** The secret the gallery link token is derived from; defaults to `GALLERY_COOKIE_SECRET`. */
  readonly linkSecret?: string | undefined;
  /** Receives counts and booking ids only. */
  readonly log?: (entry: SendRemindersLogEntry) => void;
}

export type SendRemindersLogEntry =
  | {
      readonly event: "sent" | "failed";
      readonly bookingId: string;
      readonly kind: ReminderDue["kind"];
    }
  | { readonly event: "list_failed" }
  | { readonly event: "finished"; readonly counts: SendRemindersCounts };

export interface SendRemindersCounts {
  readonly sent: number;
  /** Claimed by another run meanwhile. */
  readonly skipped: number;
  readonly failed: number;
}

export interface SendRemindersResult extends SendRemindersCounts {
  readonly failedIds: readonly string[];
  /** False when the galleries could not be listed. */
  readonly listed: boolean;
}

type Outcome = "sent" | "skipped" | "failed";

function failureOf(reason: SendEmailReason): ReminderFailure {
  if (reason === "not_configured") return "not_configured";
  if (reason === "template_unavailable" || reason === "template_invalid") {
    return "text_missing";
  }
  return "send_failed";
}

const sameReminder = (reminder: GalleryReminder, due: ReminderDue): boolean =>
  reminder.kind === due.kind &&
  new Date(reminder.forDate).getTime() === due.forDate.getTime();

function withReminder(
  gallery: GalleryDocument,
  due: ReminderDue,
  state: GalleryReminder["state"],
  reason: ReminderFailure | undefined,
  at: string,
): GalleryDocument {
  const entry: GalleryReminder = {
    kind: due.kind,
    forDate: due.forDate.toISOString(),
    state,
    ...(reason !== undefined && { reason }),
    at,
  };
  return {
    ...gallery,
    reminders: [
      ...(gallery.reminders ?? []).filter((r) => !sameReminder(r, due)),
      entry,
    ],
    updatedAt: at,
    version: gallery.version + 1,
  };
}

/** Rewrites the claim as the real outcome; one reload on a conflict. */
async function settle(
  bookingId: string,
  due: ReminderDue,
  reason: ReminderFailure,
  context: SendRemindersContext,
): Promise<void> {
  const at = context.now.toISOString();
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const found = await context.repositories.galleries.getByBooking(bookingId);
    if (!found.ok || found.value === null) return;
    const stored = await context.repositories.galleries.put(
      withReminder(found.value, due, "failed", reason, at),
      found.value.version,
    );
    if (stored.ok || stored.error.code !== "conflict") return;
  }
}

async function sendOne(
  gallery: GalleryDocument,
  due: ReminderDue,
  document: BookingDocument,
  context: SendRemindersContext,
): Promise<Outcome> {
  const { repositories, now } = context;
  const at = now.toISOString();
  const secret = linkSecretOf(context);
  const studio = await repositories.studioSettings.get();
  const siteUrl =
    context.siteUrl ?? (studio.ok ? studio.value?.siteUrl : undefined);
  let fee: string | undefined;
  if (due.kind === "deletion") {
    const settings = await repositories.pricingSettings.get();
    if (settings.ok && settings.value !== null) {
      fee = formatDollars(settings.value.restoringFeeCents);
    }
  }

  // Claim the date before sending, so an overlapping run sends nothing.
  const claimed = await repositories.galleries.put(
    withReminder(gallery, due, "sent", undefined, at),
    gallery.version,
  );
  if (!claimed.ok) {
    return claimed.error.code === "conflict" ? "skipped" : "failed";
  }

  const fail = async (reason: ReminderFailure): Promise<Outcome> => {
    await settle(document.id, due, reason, context);
    return "failed";
  };
  if (secret === undefined) return fail("not_configured");
  if (siteUrl === undefined) return fail("send_failed");
  if (due.kind === "deletion" && fee === undefined) return fail("send_failed");

  const language = document.language;
  const petName = document.pets[0]?.name;
  const base = siteUrl.replace(/\/+$/, "");
  const sent = await context.email.sendEmail({
    key:
      due.kind === "closing"
        ? "gallery-closing-reminder"
        : "gallery-deletion-reminder",
    language,
    to: document.client.email,
    data: {
      clientName: document.client.name,
      ...(petName !== undefined && { petName }),
      galleryLink: galleryLink(
        siteUrl,
        language,
        deriveLinkToken(document.id, secret),
      ),
      rulesLink: `${base}${language === "es" ? "/es" : ""}/policies/gallery`,
      ...(due.kind === "closing"
        ? { closesOn: formatStudioDate(due.forDate.toISOString(), language) }
        : {
            deletesOn: formatStudioDate(due.forDate.toISOString(), language),
            ...(fee !== undefined && { restoringFee: fee }),
          }),
    },
  });
  if (!sent.ok) return fail(failureOf(sent.reason));
  return "sent";
}

/** Sends the reminders due at `context.now`. Never throws. */
export async function sendDueReminders(
  context: SendRemindersContext,
): Promise<SendRemindersResult> {
  const log = (entry: SendRemindersLogEntry) => {
    try {
      context.log?.(entry);
    } catch {
      // A failing log callback never stops the job.
    }
  };
  const { repositories, now } = context;
  let galleries: readonly GalleryDocument[] = [];
  let bookings = new Map<string, BookingDocument>();
  let listed = true;
  try {
    const foundGalleries = await repositories.galleries.list();
    const foundBookings = await repositories.bookings.list();
    if (foundGalleries.ok && foundBookings.ok) {
      galleries = foundGalleries.value;
      bookings = new Map(foundBookings.value.map((b) => [b.id, b]));
    } else {
      listed = false;
    }
  } catch {
    listed = false;
  }
  if (!listed) log({ event: "list_failed" });

  let sent = 0;
  let skipped = 0;
  const failedIds: string[] = [];
  for (const gallery of galleries) {
    const booking = bookings.get(gallery.bookingId);
    if (booking === undefined) continue;
    let due: ReminderDue | undefined;
    let outcome: Outcome;
    try {
      // One gallery at a time, so a bad record never hides the others.
      const found = remindersDue(
        [
          {
            gallery: {
              id: gallery.id,
              bookingId: gallery.bookingId,
              publishedAt: new Date(gallery.publishedAt),
              closesAt: new Date(gallery.closesAt),
              deleteAfter: new Date(gallery.deleteAfter),
              ...(gallery.reopenedUntil !== undefined && {
                reopenedUntil: new Date(gallery.reopenedUntil),
              }),
              ...(gallery.photosDeletedAt !== undefined && {
                photosDeletedAt: new Date(gallery.photosDeletedAt),
              }),
              reminders: (gallery.reminders ?? []).map((r) => ({
                kind: r.kind,
                forDate: new Date(r.forDate),
                state: r.state,
              })),
            },
            status: booking.status,
          },
        ],
        now,
      );
      if (!found.ok) {
        outcome = "failed";
      } else {
        due = found.value[0];
        if (due === undefined) continue;
        outcome = await sendOne(gallery, due, booking, context);
      }
    } catch {
      outcome = "failed";
    }
    if (outcome === "sent") {
      sent += 1;
    } else if (outcome === "skipped") {
      skipped += 1;
      continue;
    } else {
      failedIds.push(gallery.bookingId);
    }
    if (due !== undefined) {
      log({
        event: outcome === "sent" ? "sent" : "failed",
        bookingId: gallery.bookingId,
        kind: due.kind,
      });
    }
  }
  const counts: SendRemindersCounts = {
    sent,
    skipped,
    failed: failedIds.length,
  };
  log({ event: "finished", counts });
  return { ...counts, failedIds, listed };
}
