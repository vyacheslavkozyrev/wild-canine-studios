import { z } from "zod";
import type { DocumentTime } from "./content-documents.js";
import { documentTime, documentType } from "./document-schema.js";
import { STUDIO_PLACEHOLDERS, emailMessage } from "./email-catalog.js";
import { err, ok, type Result } from "./result.js";
import { parseWith } from "./validate.js";

// The email template document of F-09 (architecture decision 30): one stored
// text per message of the catalog, a subject and a body per language. An error
// names the field in its path and a code, never the text.

export const EMAIL_LANGUAGES = ["en", "es"] as const;
export type EmailLanguage = (typeof EMAIL_LANGUAGES)[number];

export const EMAIL_SUBJECT_MAX = 150;
export const EMAIL_BODY_MAX = 20_000;

/** A text per language; a studio message has English only. */
export interface EmailTexts {
  readonly en: string;
  readonly es?: string;
}

/** What the admin saves. */
export interface EmailTemplateInput {
  readonly key: string;
  readonly subject: EmailTexts;
  readonly body: EmailTexts;
}

export interface EmailTemplateDocument extends EmailTemplateInput {
  readonly id: string;
  readonly type: "emailTemplate";
  readonly updatedAt: DocumentTime;
}

const present = (limit: number, multiline: boolean) => {
  let schema = z
    .string("required")
    .refine((value) => value.trim() !== "", "required")
    .refine((value) => value.length <= limit, "too_long");
  if (!multiline) {
    schema = schema.refine((value) => !/[\r\n]/.test(value), "invalid_text");
  }
  return schema;
};

const subjectText = present(EMAIL_SUBJECT_MAX, false);
const bodyText = present(EMAIL_BODY_MAX, true);

const texts = (schema: typeof subjectText) =>
  z.object({ en: schema, es: schema.optional() }, "required");

const templateShape = {
  key: z.string("required").refine((key) => emailMessage(key) !== undefined, {
    message: "unknown_id",
  }),
  subject: texts(subjectText),
  body: texts(bodyText),
};

function checkLanguages(
  value: {
    readonly key: string;
    readonly subject: EmailTexts;
    readonly body: EmailTexts;
  },
  ctx: z.RefinementCtx,
): void {
  const definition = emailMessage(value.key);
  if (definition === undefined) return;
  const client = definition.recipient === "client";
  for (const field of ["subject", "body"] as const) {
    const spanish = value[field].es;
    if (client && spanish === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "required",
        path: [field, "es"],
      });
    }
    if (!client && spanish !== undefined) {
      ctx.addIssue({
        code: "custom",
        message: "unknown_field",
        path: [field, "es"],
      });
    }
  }
}

export const emailTemplateInputSchema = z
  .object(templateShape, "required")
  .superRefine(checkLanguages);

export const emailTemplateDocumentSchema = z
  .object(
    {
      ...templateShape,
      id: z.string("required"),
      type: documentType("emailTemplate"),
      updatedAt: documentTime,
    },
    "required",
  )
  .superRefine(checkLanguages)
  .refine((value) => value.id === value.key, {
    message: "invalid_input",
    path: ["id"],
  });

export function validateEmailTemplateInput(
  input: unknown,
): Result<EmailTemplateInput> {
  return parseWith(emailTemplateInputSchema, input);
}

export function validateEmailTemplateDocument(
  input: unknown,
): Result<EmailTemplateDocument> {
  return parseWith(emailTemplateDocumentSchema, input);
}

/** The document saved for `input` at `now`. */
export function buildEmailTemplateDocument(
  input: EmailTemplateInput,
  now: Date,
): Result<EmailTemplateDocument> {
  const checked = validateEmailTemplateInput(input);
  if (!checked.ok) return err(checked.error.code, checked.error.path);
  return ok({
    id: checked.value.key,
    type: "emailTemplate",
    key: checked.value.key,
    subject: checked.value.subject,
    body: checked.value.body,
    updatedAt: now.toISOString(),
  });
}

export type EmailPlaceholderProblemCode =
  | "unknown_placeholder"
  | "missing_placeholder"
  | "malformed_placeholder"
  | "link_in_subject";

/** A problem in a saved text: what, where, and the placeholder name if any. */
export interface EmailPlaceholderProblem {
  readonly code: EmailPlaceholderProblemCode;
  /** `["subject", "en"]`, `["body", "es"]`. */
  readonly field: readonly ["subject" | "body", EmailLanguage];
  readonly name?: string;
}

const NAME = /^[A-Za-z][A-Za-z0-9]*$/;

/** The placeholder names in `text`, and whether a brace is left over. */
function scan(text: string): { names: string[]; malformed: boolean } {
  const names: string[] = [];
  let malformed = false;
  let index = 0;
  while (index < text.length) {
    const char = text[index];
    if (char === "{") {
      const close = text.indexOf("}", index + 1);
      const name = close === -1 ? "" : text.slice(index + 1, close);
      if (close !== -1 && NAME.test(name)) {
        names.push(name);
        index = close + 1;
        continue;
      }
      malformed = true;
    } else if (char === "}") {
      malformed = true;
    }
    index += 1;
  }
  return { names, malformed };
}

/**
 * Checks the placeholders of a template against the catalog. An unknown key
 * has no placeholders to check and returns no problem (the schema rejects it).
 */
export function checkEmailPlaceholders(
  key: string,
  input: Pick<EmailTemplateInput, "subject" | "body">,
): EmailPlaceholderProblem[] {
  const definition = emailMessage(key);
  if (definition === undefined) return [];
  const kinds = new Map<string, "text" | "link">(
    STUDIO_PLACEHOLDERS.map((name) => [name, "text"] as const),
  );
  for (const placeholder of definition.placeholders) {
    kinds.set(placeholder.name, placeholder.kind);
  }
  const problems: EmailPlaceholderProblem[] = [];
  for (const section of ["subject", "body"] as const) {
    for (const language of EMAIL_LANGUAGES) {
      const text = input[section][language];
      if (text === undefined) continue;
      const field = [section, language] as const;
      const { names, malformed } = scan(text);
      for (const name of new Set(names)) {
        const kind = kinds.get(name);
        if (kind === undefined) {
          problems.push({ code: "unknown_placeholder", field, name });
        } else if (section === "subject" && kind === "link") {
          problems.push({ code: "link_in_subject", field, name });
        }
      }
      if (malformed) problems.push({ code: "malformed_placeholder", field });
      if (section === "body") {
        for (const placeholder of definition.placeholders) {
          if (placeholder.required && !names.includes(placeholder.name)) {
            problems.push({
              code: "missing_placeholder",
              field,
              name: placeholder.name,
            });
          }
        }
      }
    }
  }
  return problems;
}
