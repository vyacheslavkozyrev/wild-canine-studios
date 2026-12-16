import {
  STRIPE_MIN_CHARGE_CENTS,
  attachCheckoutSession,
  canPay,
  freezeOrder,
  newOrder,
  payableBalance,
  selectionRequirement,
  type BookingDocument,
  type OrderDocument,
  type PayableBalance,
} from "@wcs/core";
import type { Repositories } from "../repositories/types.js";
import {
  applyBalancePayment,
  type ApplyPaymentContext,
} from "./apply-payment.js";
import { resolveOpenGallery, type SelectionContext } from "./selection.js";

// Pay and confirm (F-19 AC-015 to AC-019, AC-040 to AC-042). The routes call these; nobody
// else. Pay checks the selection rule, freezes the order, and opens one Checkout Session for
// exactly the balance `core` computed; a second Pay for the same selection returns the same
// session. A balance of $0 is confirmed without Stripe, through the path the webhook uses.
// Nothing here logs; a Stripe error never reaches a result.

/** How many times a write is retried when another request wrote first. */
const MAX_ATTEMPTS = 4;
const SESSION_LIFETIME_MS = 23 * 60 * 60 * 1000;
const PAGE_SIZE = 100;

export type PayContext = SelectionContext;

/** What Confirm needs besides a pay context: the paid path of F-20 sends the zip message and the email. */
export type ConfirmContext = PayContext &
  Pick<ApplyPaymentContext, "zipQueue" | "email" | "siteUrl">;

type Refusal =
  | { readonly kind: "locked" }
  | { readonly kind: "unknown_link" }
  | { readonly kind: "closed" }
  | { readonly kind: "unavailable" }
  /** The selection is below the needed count (D1). */
  | { readonly kind: "selection_short"; readonly missing: number }
  /** The balance is above 0 but under Stripe's minimum (D5): contact the studio. */
  | { readonly kind: "too_small" };

export type StartBalancePaymentResult =
  | { readonly kind: "checkout"; readonly url: string }
  /** The balance is $0: the page confirms instead. */
  | { readonly kind: "confirm_required" }
  | { readonly kind: "order_paid" }
  | { readonly kind: "not_configured" }
  /** Stripe refused or was unreachable; the order stays awaiting payment (AC-019). */
  | { readonly kind: "payment_failed" }
  | Refusal;

export type ConfirmResult =
  | { readonly kind: "confirmed" }
  /** The balance is above 0: it is paid through Stripe, not confirmed. */
  | { readonly kind: "payment_required" }
  | Refusal;

type Prepared =
  | {
      readonly kind: "ready";
      readonly order: OrderDocument;
      readonly booking: BookingDocument;
      readonly payable: PayableBalance;
    }
  | { readonly kind: "paid"; readonly order: OrderDocument }
  | Refusal;

async function readyPhotoCount(
  bookingId: string,
  repositories: Repositories,
): Promise<number | undefined> {
  let ready = 0;
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await repositories.photos.listByBooking(bookingId, {
      offset,
      limit: PAGE_SIZE,
    });
    if (!page.ok) return undefined;
    ready += page.value.photos.filter((p) => p.state === "ready").length;
    if (offset + PAGE_SIZE >= page.value.total) return ready;
  }
}

async function depositPaidCents(
  booking: BookingDocument,
  repositories: Repositories,
): Promise<number | undefined> {
  if (booking.depositPaymentId === undefined) return 0;
  const found = await repositories.payments.get(booking.depositPaymentId);
  if (!found.ok || found.value === null) return undefined;
  return found.value.amountCents;
}

/** The order of an open gallery, frozen for payment; nothing is stored when it cannot be paid. */
async function prepare(
  token: string,
  cookie: string | undefined,
  now: Date,
  context: PayContext,
): Promise<Prepared> {
  const { repositories } = context;
  const access = await resolveOpenGallery(token, cookie, now, context);
  if (access.kind !== "access") return access;
  const at = now.toISOString();
  const found = await repositories.bookings.get(access.bookingId);
  if (!found.ok || found.value === null) return { kind: "unavailable" };
  const booking = found.value;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const stored = await repositories.orders.getByBooking(access.bookingId);
    if (!stored.ok) return { kind: "unavailable" };
    let order =
      stored.value ??
      newOrder({
        bookingId: access.bookingId,
        galleryId: access.galleryId,
        now: at,
      });
    if (order.status === "paid") return { kind: "paid", order };

    if (order.status === "awaiting_payment" && order.frozen !== undefined) {
      const expired =
        order.checkoutExpiresAt !== undefined &&
        Date.parse(order.checkoutExpiresAt) <= now.getTime();
      if (!expired) {
        const payable = payableBalance(
          order.frozen.totals,
          STRIPE_MIN_CHARGE_CENTS,
        );
        if (!payable.ok) return { kind: "unavailable" };
        return { kind: "ready", order, booking, payable: payable.value };
      }
      // The session ran out: freeze again, keeping it so a late payment is still recognised.
      order = {
        ...order,
        status: "selecting",
        frozen: undefined,
        checkoutSessionId: undefined,
        checkoutExpiresAt: undefined,
        voided:
          order.checkoutSessionId === undefined
            ? undefined
            : { sessionId: order.checkoutSessionId, frozen: order.frozen },
        history: [...order.history, { kind: "session_voided", at }],
      };
    }

    const ready = await readyPhotoCount(access.bookingId, repositories);
    if (ready === undefined) return { kind: "unavailable" };
    const needed = selectionRequirement(booking.terms.photoCount, ready);
    if (!needed.ok) return { kind: "unavailable" };
    const check = canPay(order.chosenPhotoIds.length, needed.value);
    if (!check.ok) return { kind: "unavailable" };
    if (!check.value.allowed) {
      return { kind: "selection_short", missing: check.value.missing };
    }
    const deposit = await depositPaidCents(booking, repositories);
    if (deposit === undefined) return { kind: "unavailable" };
    const frozen = freezeOrder(order, {
      terms: booking.terms,
      referred: booking.referral !== undefined,
      depositPaidCents: deposit,
      readyPhotoCount: ready,
      now: at,
    });
    if (!frozen.ok || frozen.value.frozen === undefined) {
      return { kind: "unavailable" };
    }
    const payable = payableBalance(
      frozen.value.frozen.totals,
      STRIPE_MIN_CHARGE_CENTS,
    );
    if (!payable.ok) return { kind: "unavailable" };
    if (payable.value.kind === "too_small") return { kind: "too_small" };

    const written = await repositories.orders.put(
      { ...frozen.value, version: order.version + 1 },
      stored.value === null ? null : stored.value.version,
    );
    if (!written.ok) {
      if (written.error.code === "conflict") continue;
      return { kind: "unavailable" };
    }
    return {
      kind: "ready",
      order: written.value,
      booking,
      payable: payable.value,
    };
  }
  return { kind: "unavailable" };
}

/** The moment the order's session ends: fixed by the freeze, so two requests ask Stripe the same thing. */
function sessionEnd(order: OrderDocument): number {
  const frozenAt = order.history.findLast((h) => h.kind === "frozen")?.at;
  return Date.parse(frozenAt ?? order.updatedAt) + SESSION_LIFETIME_MS;
}

/** Pay: freezes the selection and opens (or finds) the one Checkout Session of the order. */
export async function startBalancePayment(
  token: string,
  cookie: string | undefined,
  now: Date,
  context: PayContext,
): Promise<StartBalancePaymentResult> {
  try {
    if (!context.gateway.configured) return { kind: "not_configured" };
    const prepared = await prepare(token, cookie, now, context);
    if (prepared.kind === "paid") return { kind: "order_paid" };
    if (prepared.kind !== "ready") return prepared;
    const { order, booking, payable } = prepared;
    if (payable.kind === "confirm") return { kind: "confirm_required" };
    if (payable.kind === "too_small") return { kind: "too_small" };

    const opened = await context.gateway.createBalanceCheckout({
      bookingId: booking.id,
      orderId: order.id,
      amountCents: payable.cents,
      customerEmail: booking.client.email,
      returnPath: `/${booking.language}/gallery/${token}`,
      locale: booking.language,
      expiresAt: Math.floor(sessionEnd(order) / 1000),
    });
    if (!opened.ok) {
      return opened.error === "not_configured"
        ? { kind: "not_configured" }
        : { kind: "payment_failed" };
    }
    const { sessionId, url } = opened.value;
    if (order.checkoutSessionId !== sessionId) {
      const attached = attachCheckoutSession(order, {
        sessionId,
        expiresAt: new Date(sessionEnd(order)).toISOString(),
        now: now.toISOString(),
      });
      if (!attached.ok) return { kind: "unavailable" };
      const written = await context.repositories.orders.put(
        { ...attached.value, version: order.version + 1 },
        order.version,
      );
      // A concurrent Pay recorded the same session first: both return the same address.
      if (!written.ok && written.error.code !== "conflict") {
        return { kind: "unavailable" };
      }
    }
    return { kind: "checkout", url };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Confirm selection: a balance of $0 makes the order paid with no Stripe call; idempotent. */
export async function confirmBalanceOrder(
  token: string,
  cookie: string | undefined,
  now: Date,
  context: ConfirmContext,
): Promise<ConfirmResult> {
  try {
    const prepared = await prepare(token, cookie, now, context);
    if (prepared.kind === "paid") {
      return prepared.order.frozen?.totals.balanceCents === 0
        ? { kind: "confirmed" }
        : { kind: "payment_required" };
    }
    if (prepared.kind !== "ready") return prepared;
    if (prepared.payable.kind !== "confirm") {
      return { kind: "payment_required" };
    }
    const applied = await applyBalancePayment(
      prepared.booking.id,
      { kind: "zero" },
      {
        repositories: context.repositories,
        now,
        zipQueue: context.zipQueue,
        email: context.email,
        siteUrl: context.siteUrl,
        linkSecret: context.linkSecret,
      },
    );
    return applied.kind === "paid"
      ? { kind: "confirmed" }
      : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}
