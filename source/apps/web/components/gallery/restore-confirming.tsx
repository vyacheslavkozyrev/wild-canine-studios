"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import styles from "./gallery.module.css";

/** The seconds between two reads of the page, and the most reads made by itself. */
export const REFRESH_SECONDS = 4;
export const MAX_AUTO_REFRESHES = 15;

// The page after the return from Checkout (F-21 screen 04; AC-017): the gallery is still
// closed, so the payment is being confirmed. The return address changes nothing (AC-023):
// the page only reads again, by itself a bounded number of times and on the Refresh button,
// and shows the password page once the verified webhook has reopened the gallery. After the
// last automatic read it says so and keeps the Refresh button and the studio contact.
export function RestoreConfirming({ email }: { email?: string }) {
  const t = useTranslations("Gallery.confirming");
  const router = useRouter();
  const reads = useRef(0);
  const [waiting, setWaiting] = useState(true);

  useEffect(() => {
    const timer = setInterval(() => {
      reads.current += 1;
      router.refresh();
      if (reads.current >= MAX_AUTO_REFRESHES) {
        clearInterval(timer);
        setWaiting(false);
      }
    }, REFRESH_SECONDS * 1000);
    return () => clearInterval(timer);
  }, [router]);

  return (
    <section className={styles.page}>
      <p
        className={`${styles.banner} ${styles.orderBanner} ${styles.paidBanner} ${styles.closedOn}`}
        role="status"
      >
        {t("banner")}
      </p>
      <div className={styles.closedCard}>
        <h1 className={styles.closedTitle}>{t("title")}</h1>
        <p className={styles.noticeText} aria-live="polite">
          {t(waiting ? "refreshing" : "stopped")}
        </p>
        <button
          type="button"
          className={styles.restoreButton}
          onClick={() => router.refresh()}
        >
          {t("refresh")}
        </button>
        <p className={styles.restoreNote}>
          {t("stillWaiting")}
          {email !== undefined && (
            <>
              {" "}
              <a className={styles.helpLink} href={`mailto:${email}`}>
                {t("write")}
              </a>
            </>
          )}
        </p>
      </div>
    </section>
  );
}
