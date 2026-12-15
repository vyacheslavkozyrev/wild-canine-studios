"use client";

import type { OrderLine } from "@wcs/core";
import { useTranslations } from "next-intl";
import styles from "./gallery.module.css";

/** The part of the server's selection view the order card reads (it may not import `server`). */
export interface OrderSelectionView {
  readonly chosenPhotoIds: readonly string[];
  readonly selectedCount: number;
  readonly includedCount: number;
  readonly extraPhotoCents: number;
  readonly missing: number;
  readonly lines: readonly OrderLine[];
  readonly payable: "pay" | "confirm" | "too_small" | "not_set_up";
  readonly balanceCents: number;
  readonly orderStatus: "selecting" | "awaiting_payment" | "paid";
  /** An earlier Checkout Session is void (screen 09). */
  readonly sessionVoid: boolean;
}

/** What the Pay or Confirm button does at the moment (F-19 AC-018, screens 02 to 05, 11). */
export interface OrderAction {
  readonly busy: "pay" | "confirm" | undefined;
  /** A refusal or failure of the last press, as a key of `Gallery.view.order`. */
  readonly error: "notSetUp" | "failed" | undefined;
  readonly run: () => void;
}

/** Cents as a dollar amount; the amount is formatted here, never computed. */
export function formatCents(
  cents: number,
  signed: "minus" | "whole" | undefined = undefined,
): string {
  // US dollars written as the screens draw them ($180.00) in both languages.
  const text = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    ...(signed === "whole" && cents % 100 === 0
      ? { minimumFractionDigits: 0 }
      : {}),
  }).format(cents / 100);
  return signed === "minus" ? `−${text}` : text;
}

// The order summary and the Pay or Confirm button (F-19 screens 02 to 05, 11, 12 and 15). The
// lines and totals are the server's (`core`); the page refreshes them after each saved tick,
// so while the saved selection differs from the ticked one (`inSync` false) the button waits.
export function OrderSummary({
  selection,
  serviceName,
  count,
  inSync,
  action,
  finishing,
  inSheet = false,
}: {
  selection: OrderSelectionView;
  serviceName: string;
  /** The count of ticked photos now, which may be ahead of the server's lines. */
  count: number;
  inSync: boolean;
  action: OrderAction;
  /** Payment received, the webhook not yet applied: the button reads "Finishing…". */
  finishing: boolean;
  /** In the phone sheet, which sits over the page banner, a failure is also said inline. */
  inSheet?: boolean;
}) {
  const t = useTranslations("Gallery.view.order");
  const paid = selection.orderStatus === "paid";
  const { payable, missing, includedCount, extraPhotoCents } = selection;
  const showTotal = inSync && missing === 0;
  const hasDiscount = selection.lines.some((line) => line.kind === "discount");
  const hasExtras = selection.lines.some((line) => line.kind === "extras");
  const price = formatCents(extraPhotoCents, "whole");
  const confirm = showTotal && payable === "confirm";
  const tooSmall = showTotal && payable === "too_small";
  const busyLabel = action.busy === "confirm" ? t("confirming") : t("opening");
  const label =
    action.busy !== undefined
      ? busyLabel
      : finishing
        ? t("finishing")
        : action.error === "failed"
          ? t("tryAgain")
          : confirm
            ? t("confirm")
            : showTotal && !tooSmall
              ? t("pay", { amount: formatCents(selection.balanceCents) })
              : t("payBalance");
  const reason = !inSync
    ? undefined
    : missing > 0
      ? t("needMore", { count: missing })
      : tooSmall
        ? t("tooSmall")
        : undefined;
  const disabled =
    action.busy !== undefined ||
    finishing ||
    !inSync ||
    missing > 0 ||
    tooSmall;

  return (
    <div className={styles.orderBody}>
      <p className={styles.orderCount}>
        {t("chosen", { count, included: includedCount })}
      </p>
      {showTotal ? (
        <dl className={styles.orderLines}>
          {selection.lines.map((line) => (
            <div className={styles.orderLine} key={line.kind}>
              <dt>
                {line.kind === "service" && serviceName}
                {line.kind === "discount" &&
                  t("discount", { percent: line.percent })}
                {line.kind === "extras" &&
                  t("extras", {
                    count: line.count,
                    price: formatCents(line.unitCents),
                  })}
                {line.kind === "deposit" && t("deposit")}
                {line.kind === "balance" && t(paid ? "paid" : "balance")}
              </dt>
              <dd
                className={
                  line.kind === "balance" ? styles.orderBalance : undefined
                }
              >
                {formatCents(
                  line.cents,
                  line.kind === "discount" || line.kind === "deposit"
                    ? "minus"
                    : undefined,
                )}
              </dd>
            </div>
          ))}
          {!hasExtras && (
            <div className={styles.orderLine}>
              <dt>{t("extrasNone")}</dt>
              <dd>{formatCents(0)}</dd>
            </div>
          )}
        </dl>
      ) : (
        <>
          {inSync && missing > 0 && (
            <p className={styles.orderText}>
              {t("chooseMore", { count: missing })}
            </p>
          )}
          <p className={styles.orderText}>
            {t("includes", { included: includedCount })}
          </p>
          <p className={styles.orderText}>
            {t("eachPriceShort", { price, included: includedCount })}
          </p>
          <p className={styles.orderText}>
            {t("totalLater", { needed: count + missing })}
          </p>
        </>
      )}
      {showTotal && confirm && !paid && (
        <p className={styles.orderText}>{t("nothingDue")}</p>
      )}
      {showTotal && tooSmall && !paid && (
        <p className={styles.orderText}>{t("tooSmallNote")}</p>
      )}
      {showTotal && !confirm && !tooSmall && hasExtras && hasDiscount && (
        <p className={styles.orderText}>{t("notDiscounted")}</p>
      )}
      {showTotal && !confirm && !tooSmall && !hasExtras && !paid && (
        <p className={styles.orderText}>
          {t("eachPrice", { included: includedCount, price })}
        </p>
      )}
      {paid ? (
        <p className={styles.paidFinal}>{t("paidFinal")}</p>
      ) : (
        <>
          <button
            type="button"
            className={styles.payButton}
            disabled={disabled}
            aria-busy={action.busy !== undefined}
            onClick={action.run}
          >
            {label}
          </button>
          {reason !== undefined && (
            <p className={styles.orderReason}>{reason}</p>
          )}
          {action.error !== undefined &&
            (action.error === "notSetUp" || inSheet) && (
              <p className={styles.selectError} role="alert">
                {t(action.error)}
              </p>
            )}
          {!confirm && !tooSmall && (
            <p className={styles.orderNote}>{t("changeUntilPay")}</p>
          )}
        </>
      )}
    </div>
  );
}

/** The order card at the right of the grid (below 1024 px the bar and sheet take its place). */
export function OrderCard(props: Parameters<typeof OrderSummary>[0]) {
  const t = useTranslations("Gallery.view.order");
  return (
    <aside className={styles.orderCard} aria-label={t("title")}>
      <h2 className={styles.orderTitle}>{t("title")}</h2>
      <OrderSummary {...props} />
    </aside>
  );
}
