import { emailMessage, type EmailTemplateDocument } from "@wcs/core";
import type { Repositories } from "../repositories/types.js";
import { fail, guarded, required, type ReadResult } from "./read-result.js";

// The read functions of the email templates (F-09 AC-006). Each returns the
// data or a typed error and never throws; a failed read gives `unavailable`,
// never a partial list.

export interface EmailTemplateReader {
  /** Every stored template, in the order of the message catalog. */
  readEmailTemplates(): Promise<ReadResult<readonly EmailTemplateDocument[]>>;
  /** One template; a key outside the catalog or not stored is `not_found`. */
  readEmailTemplate(key: string): Promise<ReadResult<EmailTemplateDocument>>;
}

export function createEmailTemplateReader(
  repositories: Repositories,
): EmailTemplateReader {
  const { emailTemplates } = repositories;
  return {
    readEmailTemplates: () =>
      guarded("emailTemplate", () => emailTemplates.list()),
    readEmailTemplate: async (key) =>
      emailMessage(key) === undefined
        ? fail("not_found", "emailTemplate")
        : required("emailTemplate", () => emailTemplates.get(key)),
  };
}
