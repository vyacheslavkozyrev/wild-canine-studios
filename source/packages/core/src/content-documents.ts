import { z } from "zod";
import type { LocalizedText } from "./entities";
import type { Result } from "./result";
import { parseWith, isPositiveWhole } from "./validate";

// The content documents of F-07 (architecture decision 30). They are stored
// as JSON, so `updatedAt` is an ISO 8601 time with its offset. An error names
// the field in its path and a code, never the value.

/** A time as stored in a document: ISO 8601 with an offset. */
export type DocumentTime = string;

/** The parts of the site whose text is a page text document. */
export const PAGE_TEXT_IDS = [
  "home",
  "services",
  "about",
  "faq",
  "prepare",
  "contact",
] as const;
export type PageTextId = (typeof PAGE_TEXT_IDS)[number];

/** The id of the one studio settings document. */
export const STUDIO_SETTINGS_ID = "studioSettings";

export interface StudioSettingsDocument {
  readonly id: typeof STUDIO_SETTINGS_ID;
  readonly type: "studioSettings";
  readonly name: string;
  readonly email: string;
  readonly ownerFirstName: string;
  /** `https://`, without a trailing slash (architecture decision 24). */
  readonly siteUrl: string;
  /** Empty while the owner has not supplied it. */
  readonly phone: string;
  /** Without `@`; empty while not supplied. */
  readonly instagramHandle: string;
  /** Town and state only; never a street address (idea decision 29). */
  readonly serviceArea: {
    readonly baseCity: string;
    readonly baseState: string;
    readonly radiusMiles: number;
    readonly statement: LocalizedText;
  };
  readonly updatedAt: DocumentTime;
}

export interface PageTextDocument {
  readonly id: PageTextId;
  readonly type: "pageText";
  /** Markdown, in each language. */
  readonly body: LocalizedText;
  readonly updatedAt: DocumentTime;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?(?:[ ().-]*\d){7,}[ ().-]*$/;
const SITE_URL = /^https:\/\/[^\s/]+(?:\/\S*[^\s/])?$/;
const INSTAGRAM_HANDLE = /^[A-Za-z0-9._]{1,30}$/;

/** `required` when the field is absent, otherwise `code`. */
function missingOr(code: "unknown_id" | "invalid_document_type") {
  return (issue: { readonly input?: unknown }) =>
    issue.input === undefined ? "required" : code;
}

const text = z.string("required").trim().min(1, "required");

/** Markdown keeps its spacing; it only has to hold some text. */
const markdown = z
  .string("required")
  .refine((value) => value.trim() !== "", "required");

/** Empty, or a value matching `pattern`. */
const optional = (pattern: RegExp, code: "invalid_phone" | "invalid_handle") =>
  z
    .string("required")
    .trim()
    .refine((value) => value === "" || pattern.test(value), code);

const updatedAt = z.iso.datetime({
  offset: true,
  error: (issue) => (issue.input === undefined ? "required" : "invalid_time"),
});

/**
 * An object that refuses a field it does not know: each unknown field is an
 * `unknown_field` error with that field's name in its path.
 */
function closedObject<Shape extends z.ZodRawShape>(shape: Shape) {
  return z.looseObject(shape, "required").superRefine((value, ctx) => {
    for (const key of Object.keys(value)) {
      if (!Object.hasOwn(shape, key)) {
        ctx.addIssue({ code: "custom", message: "unknown_field", path: [key] });
      }
    }
  });
}

const documentType = <T extends string>(type: T) =>
  z.literal(type, { error: missingOr("invalid_document_type") });

/**
 * The studio settings document. Strict: a field it does not know, such as a
 * street address or a postal code, is refused with `unknown_field`.
 */
export const studioSettingsDocumentSchema = closedObject({
  id: z.literal(STUDIO_SETTINGS_ID, { error: missingOr("unknown_id") }),
  type: documentType("studioSettings"),
  name: text,
  email: text.regex(EMAIL, "invalid_email"),
  ownerFirstName: text,
  siteUrl: z.string("required").regex(SITE_URL, "invalid_url"),
  phone: optional(PHONE, "invalid_phone"),
  instagramHandle: optional(INSTAGRAM_HANDLE, "invalid_handle"),
  serviceArea: closedObject({
    baseCity: text,
    baseState: text,
    radiusMiles: z.custom<number>(isPositiveWhole, "invalid_count"),
    statement: z.object({ en: text, es: text }, "required"),
  }),
  updatedAt,
});

export const pageTextDocumentSchema = z.object(
  {
    id: z.enum(PAGE_TEXT_IDS, { error: missingOr("unknown_id") }),
    type: documentType("pageText"),
    body: z.object({ en: markdown, es: markdown }, "required"),
    updatedAt,
  },
  "required",
);

export function validateStudioSettingsDocument(
  input: unknown,
): Result<StudioSettingsDocument> {
  return parseWith(studioSettingsDocumentSchema, input);
}

export function validatePageTextDocument(
  input: unknown,
): Result<PageTextDocument> {
  return parseWith(pageTextDocumentSchema, input);
}
