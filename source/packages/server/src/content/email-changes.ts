import {
  buildEmailTemplateDocument,
  checkEmailPlaceholders,
  emailMessage,
  validateEmailTemplateInput,
  type EmailPlaceholderProblemCode,
  type EmailTemplateDocument,
  type ErrorCode,
} from "@wcs/core";
import type { RepositoryError, Repositories } from "../repositories/types.js";

// The change function of the email templates (F-09 AC-021, AC-022): it checks
// the input with the schema and the placeholder check of `core` before the
// repository write, so a refused change writes nothing. Templates are read
// from the repository at each send and each read, so a save is seen at once
// and there is nothing to revalidate. An error names the field and a code,
// never the text.

/** One refused field: its path and a code; `name` is a placeholder name. */
export interface EmailFieldError {
  readonly code: ErrorCode | EmailPlaceholderProblemCode;
  readonly path: readonly string[];
  readonly name?: string;
}

export type EmailChangeError =
  | RepositoryError
  | { readonly code: "not_found" }
  | {
      readonly code: "invalid_input";
      readonly errors: readonly EmailFieldError[];
    };

export type EmailChangeResult =
  | { readonly ok: true; readonly value: EmailTemplateDocument }
  | { readonly ok: false; readonly error: EmailChangeError };

export interface EmailTemplateChanges {
  /** Saves the text of the template `key`; `now` is the time of the save. */
  saveEmailTemplate(
    key: string,
    input: unknown,
    now: Date,
  ): Promise<EmailChangeResult>;
}

const refused = (errors: readonly EmailFieldError[]): EmailChangeResult => ({
  ok: false,
  error: { code: "invalid_input", errors },
});

export function createEmailTemplateChanges(
  repositories: Repositories,
): EmailTemplateChanges {
  const { emailTemplates } = repositories;
  return {
    saveEmailTemplate: async (key, input, now) => {
      if (emailMessage(key) === undefined) {
        return { ok: false, error: { code: "not_found" } };
      }
      const checked = validateEmailTemplateInput(input);
      if (!checked.ok) {
        return refused([
          {
            code: checked.error.code,
            path: (checked.error.path ?? []).map(String),
          },
        ]);
      }
      if (checked.value.key !== key) {
        return refused([{ code: "invalid_input", path: ["key"] }]);
      }
      const problems = checkEmailPlaceholders(key, checked.value);
      if (problems.length > 0) {
        return refused(
          problems.map(({ code, field, name }) => ({
            code,
            path: field,
            ...(name === undefined ? {} : { name }),
          })),
        );
      }
      const document = buildEmailTemplateDocument(checked.value, now);
      if (!document.ok) {
        return refused([
          {
            code: document.error.code,
            path: (document.error.path ?? []).map(String),
          },
        ]);
      }
      try {
        return await emailTemplates.put(document.value);
      } catch {
        return {
          ok: false,
          error: { code: "unavailable", documentType: "emailTemplate" },
        };
      }
    },
  };
}
