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

// The photo document of F-17 (architecture §3, decision 44): a session photo
// stored in the `bookings` container with `type: "photo"`. The blob names come
// from the ids only, never from the file name.

export const PHOTO_STATES = [
  "uploading",
  "processing",
  "ready",
  "failed",
] as const;

export type PhotoState = (typeof PHOTO_STATES)[number];

/** Short codes for why a photo is `failed`; never free text. */
export const PHOTO_FAILURE_REASONS = [
  "not_an_image",
  "preview_failed",
  "original_missing",
  "artwork_missing",
] as const;

export type PhotoFailureReason = (typeof PHOTO_FAILURE_REASONS)[number];

/** The plain-words text of each reason code (shown escaped in the admin). */
export const photoFailureText: Readonly<Record<PhotoFailureReason, string>> = {
  not_an_image: "The file is not an image.",
  preview_failed: "The preview could not be made.",
  original_missing: "The original did not arrive.",
  artwork_missing: "The watermark artwork is missing.",
};

export interface PhotoDocument {
  readonly id: string;
  readonly type: "photo";
  readonly bookingId: string;
  /** Stored as text only; shown escaped. */
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly contentType: string;
  readonly state: PhotoState;
  readonly failureReason?: PhotoFailureReason | undefined;
  readonly previewWidth?: number | undefined;
  readonly previewHeight?: number | undefined;
  readonly previewBytes?: number | undefined;
  readonly uploadedAt: DocumentTime;
  readonly updatedAt: DocumentTime;
  readonly version: number;
}

const count = z
  .number({ error: missingOr("invalid_count") })
  .refine((value) => Number.isSafeInteger(value) && value >= 0, {
    error: "invalid_count",
  });

const optionalCount = count.optional();

export const photoDocumentSchema = z.object(
  {
    id: text,
    type: documentType("photo"),
    bookingId: text,
    fileName: text,
    sizeBytes: count,
    contentType: z.string({ error: missingOr("invalid_input") }),
    state: z.enum(PHOTO_STATES, "invalid_input"),
    failureReason: z.enum(PHOTO_FAILURE_REASONS, "invalid_input").optional(),
    previewWidth: optionalCount,
    previewHeight: optionalCount,
    previewBytes: optionalCount,
    uploadedAt: documentTime,
    updatedAt: documentTime,
    version: count,
  },
  "required",
);

/** Checks the shape of a stored photo document. */
export function validatePhotoDocument(input: unknown): Result<PhotoDocument> {
  return parseWith(photoDocumentSchema, input) as Result<PhotoDocument>;
}

const ACCEPTED_EXTENSIONS: Readonly<Record<string, readonly string[]>> = {
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  png: ["image/png"],
  webp: ["image/webp"],
  heic: ["image/heic", "image/heif"],
  heif: ["image/heic", "image/heif"],
};

/**
 * Whether a file is a JPEG, PNG, WebP or HEIC by its extension and its type.
 * A browser may give HEIC an empty type, so an empty type passes on the
 * extension alone; the job checks the content.
 */
export function isAcceptedPhotoFile(name: string, type: string): boolean {
  const dot = name.lastIndexOf(".");
  if (dot < 0) return false;
  const extension = name.slice(dot + 1).toLowerCase();
  if (!Object.hasOwn(ACCEPTED_EXTENSIONS, extension)) return false;
  const types = ACCEPTED_EXTENSIONS[extension];
  if (types === undefined) return false;
  const normal = type.trim().toLowerCase();
  return normal === "" || types.includes(normal);
}

function checkedId(id: string): string {
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error("invalid_input");
  return id;
}

/** The name of the original blob, from the ids only. */
export function originalBlobName(bookingId: string, photoId: string): string {
  return `${checkedId(bookingId)}/${checkedId(photoId)}`;
}

/** The name of the preview blob, from the ids only. */
export function previewBlobName(bookingId: string, photoId: string): string {
  return `${checkedId(bookingId)}/${checkedId(photoId)}.jpg`;
}

export type PhotoCounts = Readonly<Record<PhotoState, number>> & {
  readonly total: number;
};

/** The number of photos per state and in all. */
export function photoCounts(
  photos: readonly Pick<PhotoDocument, "state">[],
): PhotoCounts {
  const counts = { uploading: 0, processing: 0, ready: 0, failed: 0 };
  for (const photo of photos) counts[photo.state] += 1;
  return { ...counts, total: photos.length };
}
