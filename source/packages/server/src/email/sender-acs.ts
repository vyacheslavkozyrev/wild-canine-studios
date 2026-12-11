import { EmailClient } from "@azure/communication-email";
import type {
  EmailSender,
  EmailSendErrorKind,
  OutgoingEmail,
} from "./sender.js";

// The Azure Communication Services Email sender (F-09 AC-014, decision 38):
// the only file that imports the SDK (AC-020). It sends through the SDK's
// poller with an HTML and a plain-text part. A failure is reduced to a kind;
// the SDK's message, which can hold the address, is never kept or logged.

/** The part of the SDK's client the sender uses; tests pass a fake. */
export interface AcsEmailClient {
  beginSend(message: {
    senderAddress: string;
    replyTo: { address: string }[];
    recipients: { to: { address: string }[] };
    content: { subject: string; html: string; plainText: string };
    attachments: {
      name: string;
      contentType: string;
      contentInBase64: string;
    }[];
  }): Promise<{
    pollUntilDone(): Promise<{ status?: string }>;
  }>;
}

const statusOf = (error: unknown): number | undefined => {
  if (typeof error !== "object" || error === null) return undefined;
  const { statusCode } = error as { statusCode?: unknown };
  return typeof statusCode === "number" ? statusCode : undefined;
};

/** A 4xx other than 408 and 429 is permanent; a timeout, 429, 5xx or no status (network) is transient. */
export function classifyAcsError(error: unknown): EmailSendErrorKind {
  const status = statusOf(error);
  if (status === undefined) return "transient";
  if (status === 408 || status === 429 || status >= 500) return "transient";
  return "rejected";
}

export function createAcsEmailSender(client: AcsEmailClient): EmailSender {
  return {
    async send(email: OutgoingEmail) {
      try {
        const poller = await client.beginSend({
          senderAddress: email.from,
          replyTo: [{ address: email.replyTo }],
          recipients: { to: [{ address: email.to }] },
          content: {
            subject: email.subject,
            html: email.html,
            plainText: email.text,
          },
          attachments: email.attachments.map((attachment) => ({
            name: attachment.name,
            contentType: attachment.contentType,
            contentInBase64: Buffer.from(attachment.content).toString("base64"),
          })),
        });
        const result = await poller.pollUntilDone();
        // A finished operation that is not `Succeeded` (Failed, Canceled) is a refusal.
        return result.status === "Succeeded"
          ? { ok: true }
          : { ok: false, kind: "rejected" };
      } catch (error) {
        return { ok: false, kind: classifyAcsError(error) };
      }
    },
  };
}

/** The sender for a connection string; the caller reads `EMAIL_CONNECTION` and handles an empty value. */
export function createAcsEmailSenderFromConnection(
  connectionString: string,
): EmailSender {
  return createAcsEmailSender(new EmailClient(connectionString));
}
