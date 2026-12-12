import {
  depositCheckout,
  payPageState,
  type BookingDocument,
  type PayPageState,
} from "@wcs/core";
import type { Repositories } from "../repositories/types.js";
import { hashSigningToken } from "../release/token.js";
import { bookingEntity } from "./booking-entity.js";
import type { PaymentGateway } from "./gateway.js";

// The pay page of F-16 (AC-012, AC-013, AC-039): what `/pay/<token>` shows and
// the redirect to Stripe Checkout. The page learns the client's first name and
// the service only. Nothing here logs; no result carries the token, a Stripe id
// or an address, and the page state is read again at every call.

export interface PayPageContext {
  readonly repositories: Repositories;
  readonly now: Date;
}

export interface PayPageView {
  readonly state: PayPageState;
  /** The booking's language; absent for a page that is not found. */
  readonly language?: "en" | "es";
  readonly firstName?: string;
  readonly serviceName?: string;
}

export type PayPageRead =
  | { readonly ok: true; readonly value: PayPageView }
  | { readonly ok: false; readonly error: { readonly code: "unavailable" } };

// A token is 43 URL-safe characters; anything else is not looked up.
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{16,128}$/;

type Lookup =
  | { readonly ok: true; readonly document: BookingDocument | null }
  | { readonly ok: false };

async function findBooking(
  token: string,
  repositories: Repositories,
): Promise<Lookup> {
  if (!TOKEN_SHAPE.test(token)) return { ok: true, document: null };
  const found = await repositories.bookings.getByPayTokenHash(
    hashSigningToken(token),
  );
  return found.ok ? { ok: true, document: found.value } : { ok: false };
}

const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] ?? "";

function viewOf(
  document: BookingDocument | null,
  now: Date,
): { view: PayPageView; open: boolean } {
  if (document === null) return { view: { state: "not_found" }, open: false };
  const state = payPageState(bookingEntity(document), now);
  if (state === "not_found") return { view: { state }, open: false };
  const { language } = document;
  return {
    view: {
      state,
      language,
      firstName: firstNameOf(document.client.name),
      serviceName: document.terms.name[language],
    },
    open: state === "open",
  };
}

// A deposit already recorded as paid while the booking still awaits it (the
// webhook stored the payment and has not confirmed yet): the page is paid, and
// no second Checkout Session is created.
async function paidAlready(
  document: BookingDocument,
  repositories: Repositories,
): Promise<boolean | null> {
  const listed = await repositories.payments.listByBooking(document.id);
  if (!listed.ok) return null;
  return listed.value.some(
    (p) => p.kind === "deposit" && p.status === "succeeded",
  );
}

async function settle(
  document: BookingDocument | null,
  context: PayPageContext,
): Promise<{ view: PayPageView; open: boolean } | null> {
  const result = viewOf(document, context.now);
  if (!result.open || document === null) return result;
  const paid = await paidAlready(document, context.repositories);
  if (paid === null) return null;
  return paid
    ? { view: { ...result.view, state: "paid" }, open: false }
    : result;
}

/** The state of the page of `token` at `now`. Never throws. */
export async function readPayPage(
  token: string,
  context: PayPageContext,
): Promise<PayPageRead> {
  try {
    const looked = await findBooking(token, context.repositories);
    if (!looked.ok) return { ok: false, error: { code: "unavailable" } };
    const settled = await settle(looked.document, context);
    if (settled === null) return { ok: false, error: { code: "unavailable" } };
    return { ok: true, value: settled.view };
  } catch {
    return { ok: false, error: { code: "unavailable" } };
  }
}

export type StartPaymentResult =
  | { readonly ok: true; readonly value: { readonly redirectUrl: string } }
  | {
      readonly ok: false;
      readonly error:
        /** The page is not open: show this state's page. */
        | { readonly code: "not_open"; readonly view: PayPageView }
        | { readonly code: "not_configured" }
        | { readonly code: "unavailable" };
    };

export interface StartPaymentContext extends PayPageContext {
  readonly gateway: PaymentGateway;
}

const unavailable = { ok: false, error: { code: "unavailable" } } as const;

/**
 * Creates a fresh Checkout Session for the deposit of the booking's terms and
 * returns where to send the browser. A page that is not open creates nothing.
 * Never throws.
 */
export async function startDepositPayment(
  token: string,
  context: StartPaymentContext,
): Promise<StartPaymentResult> {
  const { repositories, gateway } = context;
  try {
    const looked = await findBooking(token, repositories);
    if (!looked.ok) return unavailable;
    const settled = await settle(looked.document, context);
    if (settled === null) return unavailable;
    const { view, open } = settled;
    const document = looked.document;
    if (!open || document === null) {
      return { ok: false, error: { code: "not_open", view } };
    }
    if (!gateway.configured) {
      return { ok: false, error: { code: "not_configured" } };
    }
    const checkout = depositCheckout(document);
    if (!checkout.ok) return unavailable;
    const created = await gateway.createDepositCheckout({
      bookingId: document.id,
      amountCents: checkout.value.amountCents,
      customerEmail: document.client.email,
      returnPath: `${document.language === "es" ? "/es" : ""}/pay/${token}`,
    });
    if (!created.ok) {
      return created.error === "not_configured"
        ? { ok: false, error: { code: "not_configured" } }
        : unavailable;
    }
    return { ok: true, value: { redirectUrl: created.value.url } };
  } catch {
    return unavailable;
  }
}
