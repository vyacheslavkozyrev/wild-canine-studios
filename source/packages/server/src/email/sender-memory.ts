import type {
  EmailSender,
  EmailSendErrorKind,
  EmailSendOutcome,
  OutgoingEmail,
} from "./sender.js";

// The in-memory sender for tests (F-09 AC-014): records each email it accepts.
// `failNext` makes the next sends fail with the given kinds, one kind per send.

export interface MemoryEmailSender extends EmailSender {
  readonly sent: readonly OutgoingEmail[];
  /** Number of send calls, failed ones included. */
  readonly attempts: number;
  failNext(...kinds: EmailSendErrorKind[]): void;
}

export function createMemoryEmailSender(): MemoryEmailSender {
  const sent: OutgoingEmail[] = [];
  const failures: EmailSendErrorKind[] = [];
  let attempts = 0;
  return {
    sent,
    get attempts() {
      return attempts;
    },
    failNext(...kinds) {
      failures.push(...kinds);
    },
    send(email): Promise<EmailSendOutcome> {
      attempts += 1;
      const kind = failures.shift();
      if (kind !== undefined) {
        return Promise.resolve({ ok: false, kind });
      }
      sent.push(email);
      return Promise.resolve({ ok: true });
    },
  };
}
