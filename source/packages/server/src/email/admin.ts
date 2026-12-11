import {
  checkEmailPlaceholders,
  emailMessage,
  resolveEmailLanguage,
  validateEmailTemplateInput,
} from "@wcs/core";
import type { EmailLanguage } from "@wcs/core";
import type { EmailFieldError } from "../content/email-changes.js";
import type { ContentReader } from "../content/read.js";
import { renderEmail } from "./render.js";
import type { RenderedEmail } from "./render.js";
import type { EmailService, SendEmailResult } from "./send.js";

// The admin helpers of the email templates (F-09 AC-023, AC-024). A preview
// renders the given, possibly unsaved, text through the same function as a
// send and writes and sends nothing. A test send sends the saved text through
// the same service as a real send, to the studio's email only.

export type PreviewEmailResult =
  | {
      readonly ok: true;
      readonly value: Partial<Record<EmailLanguage, RenderedEmail>>;
    }
  | {
      readonly ok: false;
      readonly error:
        | { readonly code: "not_found" }
        | { readonly code: "unavailable" }
        | {
            readonly code: "invalid_input";
            readonly errors: readonly EmailFieldError[];
          };
    };

export interface EmailAdminDeps {
  readonly content: Pick<ContentReader, "studioSettings">;
  readonly service: Pick<EmailService, "sendEmail">;
  /** `http://localhost` links are accepted outside production. */
  readonly allowLocalhost?: boolean;
}

const invalid = (errors: readonly EmailFieldError[]): PreviewEmailResult => ({
  ok: false,
  error: { code: "invalid_input", errors },
});

export function createEmailAdmin(deps: EmailAdminDeps) {
  return {
    async previewEmail(
      key: string,
      input: unknown,
    ): Promise<PreviewEmailResult> {
      const definition = emailMessage(key);
      if (definition === undefined) {
        return { ok: false, error: { code: "not_found" } };
      }
      const checked = validateEmailTemplateInput(input);
      if (!checked.ok) {
        return invalid([
          {
            code: checked.error.code,
            path: (checked.error.path ?? []).map(String),
          },
        ]);
      }
      if (checked.value.key !== key) {
        return invalid([{ code: "invalid_input", path: ["key"] }]);
      }
      const problems = checkEmailPlaceholders(key, checked.value);
      if (problems.length > 0) {
        return invalid(
          problems.map(({ code, field, name }) => ({
            code,
            path: field,
            ...(name === undefined ? {} : { name }),
          })),
        );
      }
      let studio;
      try {
        studio = await deps.content.studioSettings();
      } catch {
        return { ok: false, error: { code: "unavailable" } };
      }
      if (!studio.ok) return { ok: false, error: { code: "unavailable" } };

      const value: Partial<Record<EmailLanguage, RenderedEmail>> = {};
      for (const language of languagesOf(key)) {
        const rendered = renderEmail({
          key,
          language,
          data: definition.sample,
          template: checked.value,
          studio: studio.value,
          allowLocalhost: deps.allowLocalhost ?? false,
        });
        if (!rendered.ok) {
          return invalid([{ code: "invalid_input", path: ["body", language] }]);
        }
        value[language] = rendered.value;
      }
      return { ok: true, value };
    },

    async sendTestEmail(key: string): Promise<SendEmailResult> {
      const definition = emailMessage(key);
      if (definition === undefined) {
        return { ok: false, reason: "template_unavailable" };
      }
      for (const language of languagesOf(key)) {
        const result = await deps.service.sendEmail({
          key,
          language,
          data: definition.sample,
          test: true,
        });
        if (!result.ok) return result;
      }
      return { ok: true };
    },
  };
}

/** English, and Spanish as well for a client message. */
function languagesOf(key: string): EmailLanguage[] {
  return resolveEmailLanguage(key, "es") === "es" ? ["en", "es"] : ["en"];
}

export type EmailAdmin = ReturnType<typeof createEmailAdmin>;
