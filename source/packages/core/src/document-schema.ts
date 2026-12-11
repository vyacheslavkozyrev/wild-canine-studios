import { z } from "zod";
import type { ErrorCode } from "./result.js";

// Schema parts shared by the F-07 document schemas. Internal to `core`: not
// exported from `index.ts`, so they are not part of its public API.

/** `required` when the field is absent, otherwise `code`. */
export function missingOr(code: ErrorCode) {
  return (issue: { readonly input?: unknown }) =>
    issue.input === undefined ? "required" : code;
}

/** A text that holds something besides spaces; stored trimmed. */
export const text = z.string("required").trim().min(1, "required");

/** Markdown keeps its spacing; it only has to hold some text. */
export const markdown = z
  .string("required")
  .refine((value) => value.trim() !== "", "required");

/** A time as stored in a document: ISO 8601 with an offset. */
export const documentTime = z.iso.datetime({
  offset: true,
  error: (issue) => (issue.input === undefined ? "required" : "invalid_time"),
});

/** The document's `type` field, which must be exactly `type`. */
export const documentType = <T extends string>(type: T) =>
  z.literal(type, { error: missingOr("invalid_document_type") });
