"use client";

import { useTranslations } from "next-intl";
import styles from "./gallery.module.css";
import type { OrderNoticeKind } from "./order-state";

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
