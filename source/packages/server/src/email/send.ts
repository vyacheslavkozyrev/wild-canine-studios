import { emailMessage, resolveEmailLanguage } from "@wcs/core";
import type { EmailLanguage } from "@wcs/core";
import type { EmailTemplateReader } from "../content/email-read.js";
import type { ContentReader } from "../content/read.js";
import { renderEmail } from "./render.js";
import type { EmailAttachment, EmailSender } from "./sender.js";
import { createAcsEmailSenderFromConnection } from "./sender-acs.js";

// sendEmail (F-09 AC-013 to AC-019): reads the stored template, renders it and
// sends it through the sender port. It never throws for a send problem and
// returns only a reason; nothing it returns or logs holds an address, a
// subject, a body, a link, an attachment name or the connection string.

export type SendEmailReason =
  | "invalid_data"
  | "missing_data"
  | "unknown_data"
  | "template_unavailable"
  | "template_invalid"
  | "not_configured"
  | "rejected"
  | "unavailable"
  | "attachment_not_allowed";

export type SendEmailResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: SendEmailReason };

export interface SendEmailInput {
  readonly key: string;
  readonly language: unknown;
  /** The client's address; ignored for a studio message. */
  readonly to?: string;
  readonly data: Readonly<Record<string, string>>;
  readonly attachments?: readonly EmailAttachment[];
  /** A test send (F-09 AC-024): to the studio's email, `[Test] ` before the subject. */
  readonly test?: boolean;
}

/** The clock port: the wait before the one retry. */
export interface EmailClock {
  wait(milliseconds: number): Promise<void>;
}

/** The one log line of a send: nothing else is ever logged. */
export interface EmailLogEntry {
  readonly key: string;
  readonly language: EmailLanguage;
  readonly outcome: "sent" | "failed";
  readonly errorKind: SendEmailReason | null;
}

export interface EmailServiceDeps {
  /** The read functions; the email code never touches a repository. */
  readonly templates: Pick<EmailTemplateReader, "readEmailTemplate">;
  readonly content: Pick<ContentReader, "studioSettings">;
  readonly clock?: EmailClock;
  /** The connection string; defaults to `EMAIL_CONNECTION`. Empty is `not_configured`. */
  readonly connection?: () => string | undefined;
  readonly createSender?: (connection: string) => EmailSender;
  readonly log?: (entry: EmailLogEntry) => void;
  /** `http://localhost` links are accepted outside production. */
  readonly allowLocalhost?: boolean;
}

const RETRY_WAIT_MS = 2000;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ADDRESS =
  /^[^\s@,;<>()[\]\\"]+@[^\s@,;<>()[\]\\"]+\.[^\s@,;<>()[\]\\"]+$/;

const realClock: EmailClock = {
  wait: (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, milliseconds)),
};

const isAddress = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 254 && ADDRESS.test(value);

export function createEmailService(deps: EmailServiceDeps) {
  const clock = deps.clock ?? realClock;
  const connection = deps.connection ?? (() => process.env.EMAIL_CONNECTION);
  const createSender = deps.createSender ?? createAcsEmailSenderFromConnection;
  const log =
    deps.log ??
    ((entry: EmailLogEntry) => {
      console.info(
        `email key=${entry.key} language=${entry.language} outcome=${entry.outcome} error=${entry.errorKind ?? "none"}`,
      );
    });

  async function deliver(
    sender: EmailSender,
    email: Parameters<EmailSender["send"]>[0],
  ): Promise<SendEmailResult> {
    const attempt = async () => {
      try {
        return await sender.send(email);
      } catch {
        return { ok: false, kind: "transient" } as const;
      }
    };
    let outcome = await attempt();
    if (!outcome.ok && outcome.kind === "transient") {
      await clock.wait(RETRY_WAIT_MS);
      outcome = await attempt();
    }
    if (outcome.ok) return { ok: true };
    return {
      ok: false,
      reason: outcome.kind === "rejected" ? "rejected" : "unavailable",
    };
  }

  async function run(input: SendEmailInput): Promise<SendEmailResult> {
    const definition = emailMessage(input.key);
    if (definition === undefined) {
      return { ok: false, reason: "template_unavailable" };
    }
    const attachments = input.attachments ?? [];
    const size = attachments.reduce((sum, a) => sum + a.content.length, 0);
    if (
      attachments.length > 0 &&
      (!definition.attachmentAllowed ||
        size > MAX_ATTACHMENT_BYTES ||
        attachments.some((a) => a.contentType !== "application/pdf"))
    ) {
      return { ok: false, reason: "attachment_not_allowed" };
    }
    if (
      definition.recipient === "client" &&
      input.test !== true &&
      !isAddress(input.to)
    ) {
      return { ok: false, reason: "invalid_data" };
    }

    const template = await deps.templates.readEmailTemplate(input.key);
    const studio = await deps.content.studioSettings();
    if (!template.ok || !studio.ok) {
      return { ok: false, reason: "template_unavailable" };
    }

    const rendered = renderEmail({
      key: input.key,
      language: input.language,
      data: input.data,
      template: template.value,
      studio: studio.value,
      allowLocalhost: deps.allowLocalhost ?? false,
    });
    if (!rendered.ok) {
      const { error } = rendered;
      if (error.code === "invalid_data") {
        const first = error.problems[0];
        return { ok: false, reason: first?.code ?? "invalid_data" };
      }
      return {
        ok: false,
        reason:
          error.code === "template_invalid"
            ? "template_invalid"
            : "template_unavailable",
      };
    }

    const connectionString = connection();
    if (connectionString === undefined || connectionString.trim() === "") {
      return { ok: false, reason: "not_configured" };
    }
    let sender: EmailSender;
    try {
      sender = createSender(connectionString);
    } catch {
      // A malformed connection string is a setting problem; the SDK's message is dropped.
      return { ok: false, reason: "not_configured" };
    }

    const studioEmail = studio.value.email;
    const to =
      definition.recipient === "studio" || input.test === true
        ? studioEmail
        : (input.to ?? "");
    return deliver(sender, {
      from: studioEmail,
      replyTo: studioEmail,
      to,
      subject:
        input.test === true
          ? `[Test] ${rendered.value.subject}`
          : rendered.value.subject,
      html: rendered.value.html,
      text: rendered.value.text,
      attachments,
    });
  }

  return {
    async sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
      let result: SendEmailResult;
      try {
        result = await run(input);
      } catch {
        result = { ok: false, reason: "unavailable" };
      }
      const known = emailMessage(input.key) !== undefined;
      log({
        key: known ? input.key : "unknown",
        language: resolveEmailLanguage(input.key, input.language),
        outcome: result.ok ? "sent" : "failed",
        errorKind: result.ok ? null : result.reason,
      });
      return result;
    },
  };
}

export type EmailService = ReturnType<typeof createEmailService>;
