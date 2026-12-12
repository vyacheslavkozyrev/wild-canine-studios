import { paymentGatewayFromEnv } from "@wcs/server";
import { revalidateContent } from "../../../site/revalidate";
import { contentRepositories } from "../../../site/content";
import { emailService } from "../book/book-endpoint";
import {
  adminJson,
  adminMethodNotAllowed,
  readJsonBody,
} from "./admin-endpoint";

// What the booking action routes share (F-16 AC-006, AC-007, AC-010, AC-014,
// AC-015, AC-034, AC-036): the context of a change function and the answer
// to its result. A route checks the body's shape only; every rule is `core`'s,
// through the change function. No answer holds a person's data or a token.

/** The path segment of a booking route. */
export interface BookingContext {
  readonly params: Promise<{ id: string }>;
}

/** The context the change functions of a booking are given. */
export function bookingActionContext() {
  return {
    repositories: contentRepositories(),
    email: emailService(),
    now: new Date(),
    siteUrl: process.env.SITE_URL?.trim() || undefined,
    revalidate: revalidateContent,
  };
}

/**
 * 503 `not_configured` while Stripe is not set up, else `null` (F-16 AC-039):
 * an approval or a resent pay link would send a link that cannot be paid, so
 * the routes ask this before they change or send anything.
 */
export function paymentsNotConfigured(): Response | null {
  return paymentGatewayFromEnv().configured
    ? null
    : adminJson({ error: "not_configured" }, 503);
}

type ActionOutcome =
  | {
      readonly ok: true;
      readonly value: {
        readonly status: string;
        readonly agreedTime?: string | undefined;
        readonly depositDeadline?: string | undefined;
      };
    }
  | {
      readonly ok: false;
      readonly error: {
        readonly code: string;
        readonly path?: unknown;
        readonly emailSent?: boolean;
      };
    };

/**
 * The answer to a booking action: 200 with the new state; 404 `not_found`;
 * 409 `transition_not_allowed` or `no_deposit_to_refund` (nothing changed);
 * 502 `refund_failed` (`stored: false`: nothing changed, retry), and
 * `email_not_sent` or `slot_not_freed` (`stored: true`: the change stands and
 * a follow-up failed; `emailSent` tells whether the email went out); 503
 * `not_configured` or `unavailable`; 400 with `core`'s code and field path,
 * never the value.
 */
export function bookingActionResult(outcome: ActionOutcome): Response {
  if (outcome.ok) {
    const { status, agreedTime, depositDeadline } = outcome.value;
    return adminJson({
      status,
      ...(agreedTime !== undefined && { agreedTime }),
      ...(depositDeadline !== undefined && { depositDeadline }),
    });
  }
  const { code, path, emailSent } = outcome.error;
  switch (code) {
    case "not_found":
      return adminJson({ error: code }, 404);
    case "transition_not_allowed":
      return adminJson(
        { error: code, ...(path === undefined ? {} : { path }) },
        409,
      );
    case "no_deposit_to_refund":
      return adminJson({ error: code, stored: false }, 409);
    case "refund_failed":
      return adminJson({ error: code, stored: false }, 502);
    case "email_not_sent":
      return adminJson({ error: code, stored: true, emailSent: false }, 502);
    case "slot_not_freed":
      return adminJson(
        { error: code, stored: true, emailSent: emailSent === true },
        502,
      );
    case "not_configured":
    case "unavailable":
      return adminJson({ error: code }, 503);
    default:
      return adminJson(
        { error: code, ...(path === undefined ? {} : { path }) },
        400,
      );
  }
}

export type NoteBody =
  | { readonly ok: true; readonly input: { readonly note?: string } }
  | { readonly ok: false; readonly response: Response };

/** The `{ note? }` body of a decline or a cancellation: the shape only. */
export async function readNoteBody(request: Request): Promise<NoteBody> {
  const body = await readJsonBody(request);
  if (!body.ok) return body;
  const { note } = body.value;
  if (note !== undefined && typeof note !== "string") {
    return {
      ok: false,
      response: adminJson({ error: "invalid_input", path: ["note"] }, 400),
    };
  }
  return { ok: true, input: note === undefined ? {} : { note } };
}

/** The answer to a method the booking action routes do not serve. */
export const postOnly = adminMethodNotAllowed("POST");
