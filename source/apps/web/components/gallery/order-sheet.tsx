"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { formatCents, OrderSummary } from "./order-card";
import styles from "./gallery.module.css";

type SummaryProps = Parameters<typeof OrderSummary>[0];

// Tab and Shift+Tab stay inside the open sheet: the page behind it is not reachable.
function keepFocusInside(event: KeyboardEvent, sheet: HTMLElement | null) {
  const stops = sheet?.querySelectorAll<HTMLElement>(
    "button:not(:disabled), a[href]",
  );
  const first = stops?.item(0);
  const last = stops?.item(stops.length - 1);
  if (first === undefined || last === undefined) return;
  const active = document.activeElement;
  if (!sheet?.contains(active)) {
    event.preventDefault();
    first.focus();
  } else if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

// The phone's sticky bar and order sheet (F-19 screens 14 and 15; AC-047): the bar keeps the
// balance in view, "Review and pay" opens the summary with Pay and "Back to photos". Shown
// below 1024 px only; the order card takes over from there.
export function OrderBar(props: SummaryProps) {
  const t = useTranslations("Gallery.view.order");
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement | null>(null);
  const back = useRef<HTMLButtonElement | null>(null);
  const dialog = useRef<HTMLDivElement | null>(null);
  const { selection, inSync } = props;
  const paid = selection.orderStatus === "paid";
  const waiting = !paid && (!inSync || selection.missing > 0);

  useEffect(() => {
    if (!open) return;
    back.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
      if (event.key === "Tab") keepFocusInside(event, dialog.current);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function close() {
    setOpen(false);
    opener.current?.focus();
  }

  return (
    <>
      <div className={styles.orderBar} role="region" aria-label={t("bar")}>
        <p className={styles.orderBarText}>
          {waiting ? (
            t("chosen", {
              count: props.count,
              included: selection.includedCount,
            })
          ) : (
            <>
              <span className={styles.orderBarLabel}>
                {t(paid ? "paid" : "balance")}
              </span>
              <span className={styles.orderBarAmount}>
                {formatCents(selection.balanceCents)}
              </span>
            </>
          )}
        </p>
        <button
          type="button"
          ref={opener}
          className={styles.payButton}
          onClick={() => setOpen(true)}
        >
          {t(paid ? "viewOrder" : "review")}
        </button>
      </div>
      {open && (
        <div className={styles.sheetBackdrop}>
          <div
            className={styles.sheet}
            ref={dialog}
            role="dialog"
            aria-modal="true"
            aria-label={t("sheet")}
          >
            <h2 className={styles.orderTitle}>{t("title")}</h2>
            <OrderSummary {...props} inSheet />
            <button
              type="button"
              ref={back}
              className={styles.sheetBack}
              onClick={close}
            >
              {t("back")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
