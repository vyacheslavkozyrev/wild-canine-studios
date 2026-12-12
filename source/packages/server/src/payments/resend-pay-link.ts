import type { BookingDocument } from "@wcs/core";
import { newSigningToken } from "../release/token.js";
import {
  sendPayLink,
  type ApproveContext,
  type ApproveError,
} from "./approve.js";

// The photographer resends the pay link of a booking awaiting its deposit
// (F-16 AC-014): a new token replaces the old one, which stops working, and the
// approval email goes out again. Refused in another state and after the
// deadline. Nothing here logs and no error carries a value.

export type ResendResult =
  | { readonly ok: true; readonly value: BookingDocument }
  | { readonly ok: false; readonly error: ApproveError };

const fail = (code: "not_found" | "unavailable" | "email_not_sent") =>
  ({ ok: false, error: { code } }) as const;

const refused = (path?: readonly string[]) =>
  ({
    ok: false,
    error: {
      code: "transition_not_allowed",
      ...(path !== undefined && { path }),
    },
  }) as ResendResult;

/** Sends a new pay link at `context.now`. Never throws. */
export async function resendPayLink(
  id: string,
  context: ApproveContext,
): Promise<ResendResult> {
  const { repositories, now } = context;
  try {
    const found = await repositories.bookings.get(id);
    if (!found.ok) return fail("unavailable");
    const document = found.value;
    if (document === null) return fail("not_found");
    if (document.status !== "awaiting_deposit") return refused(["status"]);
    const deadline = document.depositDeadline;
    if (
      deadline === undefined ||
      now.getTime() >= new Date(deadline).getTime()
    ) {
      return refused(["depositDeadline"]);
    }
    const studio = await repositories.studioSettings.get();
    const siteUrl =
      context.siteUrl ?? (studio.ok ? studio.value?.siteUrl : undefined);
    if (siteUrl === undefined) return fail("unavailable");

    const { token, hash } = newSigningToken();
    const resent: BookingDocument = {
      ...document,
      payTokenHash: hash,
      updatedAt: now.toISOString(),
    };
    // Conditional on the state; a payment or decline in between wins.
    const stored = await repositories.bookings.putIfStatus(
      resent,
      "awaiting_deposit",
    );
    if (!stored.ok) {
      return stored.error.code === "conflict"
        ? refused(["status"])
        : fail("unavailable");
    }
    const sent = await sendPayLink(resent, token, siteUrl, context.email);
    return sent.ok ? { ok: true, value: resent } : fail("email_not_sent");
  } catch {
    return fail("unavailable");
  }
}
