"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { formatCents, OrderSummary } from "./order-card";
import styles from "./gallery.module.css";

type SummaryProps = Parameters<typeof OrderSummary>[0];

// The phone's sticky bar and order sheet (F-19 screens 14 and 15; AC-047): the bar keeps the
// balance in view, "Review and pay" opens the summary with Pay and "Back to photos". Shown
// below 1024 px only; the order card takes over from there.
export function OrderBar(props: SummaryProps) {
  const t = useTranslations("Gallery.view.order");
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement | null>(null);
  const back = useRef<HTMLButtonElement | null>(null);
  const { selection, inSync } = props;
  const waiting = !inSync || selection.missing > 0;

  useEffect(() => {
    if (!open) return;
    back.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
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
              <span className={styles.orderBarLabel}>{t("balance")}</span>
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
          {t("review")}
        </button>
      </div>
      {open && (
        <div className={styles.sheetBackdrop}>
          <div
            className={styles.sheet}
            role="dialog"
            aria-modal="true"
            aria-label={t("sheet")}
          >
            <h2 className={styles.orderTitle}>{t("title")}</h2>
            <OrderSummary {...props} />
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
