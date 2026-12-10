// The email-sender port (F-09 AC-014): one recipient, subject, HTML, text and
// attachments. An implementation never throws for a send problem and never
// puts an address, a subject, a body or a connection string in what it returns.

export interface EmailAttachment {
  readonly name: string;
  readonly contentType: string;
  readonly content: Uint8Array;
}

export interface OutgoingEmail {
  readonly from: string;
  readonly replyTo: string;
  readonly to: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly attachments: readonly EmailAttachment[];
}

/** `rejected`: the service refused the message (permanent); `transient`: worth one retry. */
export type EmailSendErrorKind = "rejected" | "transient";

export type EmailSendOutcome =
  | { readonly ok: true }
  | { readonly ok: false; readonly kind: EmailSendErrorKind };

export interface EmailSender {
  send(email: OutgoingEmail): Promise<EmailSendOutcome>;
}
