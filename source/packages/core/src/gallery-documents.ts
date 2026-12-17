import { z } from "zod";
import type { DocumentTime } from "./content-documents.js";
import {
  documentTime,
  documentType,
  missingOr,
  text,
} from "./document-schema.js";
import type { Result } from "./result.js";
import { parseWith } from "./validate.js";

// The gallery document of F-18 (architecture §3, decision 45): one per booking
// in the `bookings` container with `type: "gallery"`. It holds hashes only:
// never the link token, the password or a cookie value.

export const GALLERY_EMAIL_STATES = ["pending", "sent", "failed"] as const;

export type GalleryEmailState = (typeof GALLERY_EMAIL_STATES)[number];

export const GALLERY_HISTORY_KINDS = [
  "published",
  "link_resent",
  "password_changed",
  "closed",
  "restored",
  "photos_deleted",
] as const;

export type GalleryHistoryKind = (typeof GALLERY_HISTORY_KINDS)[number];

export const GALLERY_REMINDER_KINDS = ["closing", "deletion"] as const;

export type GalleryReminderKind = (typeof GALLERY_REMINDER_KINDS)[number];

export const GALLERY_REMINDER_STATES = ["sent", "failed"] as const;

export type GalleryReminderState = (typeof GALLERY_REMINDER_STATES)[number];

export interface GalleryEmailStatus {
  readonly state: GalleryEmailState;
  /** A short code such as `not_configured`; never free text. */
  readonly reason?: string | undefined;
  readonly sentAt?: DocumentTime | undefined;
}

/** Who did what and when; carries no secret. */
export interface GalleryHistoryEntry {
  readonly kind: GalleryHistoryKind;
  readonly by: string;
  readonly at: DocumentTime;
  /** F-21: the restoring payment of a `restored` entry; an id, never a secret. */
  readonly paymentId?: string | undefined;
}

/** F-21: the open restoring Checkout session (one at a time). */
export interface GalleryRestoring {
  readonly checkoutSessionId: string;
  readonly expiresAt: DocumentTime;
}

/** F-21: one reminder email, once per kind and date. */
export interface GalleryReminder {
  readonly kind: GalleryReminderKind;
  /** The close or deletion time the reminder is for. */
  readonly forDate: DocumentTime;
  readonly state: GalleryReminderState;
  /** A short code such as `not_configured`; never free text. */
  readonly reason?: string | undefined;
  readonly at: DocumentTime;
}

export interface GalleryDocument {
  readonly id: string;
  readonly type: "gallery";
  readonly bookingId: string;
  /** SHA-256 of the link token. */
  readonly linkTokenHash: string;
  /** Salted hash of the normalised password. */
  readonly passwordHash: string;
  /** Carried by the unlock cookie; a change ends every older cookie. */
  readonly passwordVersion: number;
  readonly publishedAt: DocumentTime;
  readonly closesAt: DocumentTime;
  readonly deleteAfter: DocumentTime;
  /** F-21: end of the day `reopenDays` after a restoring payment. */
  readonly reopenedUntil?: DocumentTime | undefined;
  readonly closedAt?: DocumentTime | undefined;
  readonly photosDeletedAt?: DocumentTime | undefined;
  readonly restoring?: GalleryRestoring | undefined;
  readonly reminders?: readonly GalleryReminder[] | undefined;
  readonly email: GalleryEmailStatus;
  readonly history: readonly GalleryHistoryEntry[];
  readonly updatedAt: DocumentTime;
  readonly version: number;
}

const count = z
  .number({ error: missingOr("invalid_count") })
  .refine((value) => Number.isSafeInteger(value) && value >= 0, {
    error: "invalid_count",
  });

const emailSchema = z
  .object(
    {
      state: z.enum(GALLERY_EMAIL_STATES, "invalid_input"),
      reason: z
        .string("invalid_input")
        .regex(/^[a-z][a-z0-9_]*$/, "invalid_input")
        .optional(),
      sentAt: documentTime.optional(),
    },
    "required",
  )
  .superRefine((email, context) => {
    if (email.state === "failed" && email.reason === undefined) {
      context.addIssue({
        code: "custom",
        path: ["reason"],
        message: "required",
      });
    }
    if (email.state === "sent" && email.sentAt === undefined) {
      context.addIssue({
        code: "custom",
        path: ["sentAt"],
        message: "required",
      });
    }
  });

const historySchema = z.object(
  {
    kind: z.enum(GALLERY_HISTORY_KINDS, "invalid_input"),
    by: text,
    at: documentTime,
    paymentId: z
      .string("invalid_input")
      .trim()
      .min(1, "invalid_input")
      .optional(),
  },
  "required",
);

const restoringSchema = z.object(
  { checkoutSessionId: text, expiresAt: documentTime },
  "required",
);

const reminderSchema = z
  .object(
    {
      kind: z.enum(GALLERY_REMINDER_KINDS, "invalid_input"),
      forDate: documentTime,
      state: z.enum(GALLERY_REMINDER_STATES, "invalid_input"),
      reason: z
        .string("invalid_input")
        .regex(/^[a-z][a-z0-9_]*$/, "invalid_input")
        .optional(),
      at: documentTime,
    },
    "required",
  )
  .superRefine((reminder, context) => {
    if (reminder.state === "failed" && reminder.reason === undefined) {
      context.addIssue({
        code: "custom",
        path: ["reason"],
        message: "required",
      });
    }
  });

export const galleryDocumentSchema = z.object(
  {
    id: text,
    type: documentType("gallery"),
    bookingId: text,
    linkTokenHash: text,
    passwordHash: text,
    passwordVersion: count,
    publishedAt: documentTime,
    closesAt: documentTime,
    deleteAfter: documentTime,
    reopenedUntil: documentTime.optional(),
    closedAt: documentTime.optional(),
    photosDeletedAt: documentTime.optional(),
    restoring: restoringSchema.optional(),
    reminders: z.array(reminderSchema, "required").optional(),
    email: emailSchema,
    history: z.array(historySchema, "required"),
    updatedAt: documentTime,
    version: count,
  },
  "required",
);

/** Checks the shape of a stored gallery document. */
export function validateGalleryDocument(
  input: unknown,
): Result<GalleryDocument> {
  return parseWith(galleryDocumentSchema, input) as Result<GalleryDocument>;
}

/** The id of a booking's gallery document. */
export function galleryDocumentId(bookingId: string): string {
  return `gallery-${bookingId}`;
}
