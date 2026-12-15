"use client";

import { useTranslations } from "next-intl";
import styles from "./gallery.module.css";

/** The return from Checkout the address names; it only picks the wording (F-19 AC-016). */
export type PaymentReturn = "done" | "cancelled";

export type OrderNoticeKind =
  "failed" | "paid" | "finishing" | "voided" | "cancelled";

/** The order state the notice and the read-only state come from (the server's view). */
export interface OrderStateView {
  readonly orderStatus: "selecting" | "awaiting_payment" | "paid";
  readonly sessionVoid: boolean;
}

/** The `?payment=` value of the return address; anything else is no return. */
export function paymentReturnOf(
  value: string | string[] | undefined,
): PaymentReturn | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  return first === "done" || first === "cancelled" ? first : undefined;
}

/**
 * Which notice the page shows (F-19 screens 06 to 10). The state is the order's, never the
 * address's: `payment` only chooses between the finishing and cancelled wordings.
 */
export function noticeKindOf(
  state: OrderStateView,
  payment: PaymentReturn | undefined,
  failed: boolean,
): OrderNoticeKind | undefined {
  if (failed && state.orderStatus !== "paid") return "failed";
  if (state.orderStatus === "paid") return "paid";
  if (state.orderStatus === "awaiting_payment" && payment === "done")
    return "finishing";
  if (state.sessionVoid) return "voided";
  if (payment === "cancelled") return "cancelled";
  return undefined;
}

/**
 * How the selection behaves: `edit`, `locked` (payment received, the webhook not yet applied:
 * drawn but not changeable) or `final` (paid: no controls, the chosen photos marked).
 */
export function selectionModeOf(
  state: OrderStateView,
  payment: PaymentReturn | undefined,
): "edit" | "locked" | "final" {
  if (state.orderStatus === "paid") return "final";
  if (state.orderStatus === "awaiting_payment" && payment === "done")
    return "locked";
  return "edit";
}

// The banner above the grid for the states of the payment (F-19 screens 06 to 10). Amber for
// finishing, cancelled and void, red for a payment that could not start, green once paid.
export function OrderNotice({ kind }: { kind: OrderNoticeKind }) {
  const t = useTranslations("Gallery.view.notice");
  const tone =
    kind === "failed"
      ? styles.errorBanner
      : kind === "paid"
        ? styles.paidBanner
        : styles.lockedBanner;
  return (
    <p
      className={`${styles.banner} ${styles.orderBanner} ${tone}`}
      role={kind === "failed" ? "alert" : "status"}
    >
      {t(kind)}
      {kind === "finishing" && ` ${t("finishingLate")}`}
    </p>
  );
}
