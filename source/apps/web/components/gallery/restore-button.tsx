"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import styles from "./gallery.module.css";

// A change goes through the site's HTTP route, as the client component may not call `server`.
const restoreUrl = (token: string) =>
  `/api/gallery/${encodeURIComponent(token)}/restore`;

// The Restore button of the closed page (F-21 screens 01, 02, 05 and 13; AC-009, AC-013,
// AC-014, AC-015). It posts nothing: the route reads the fee on the server and answers the
// Checkout address, which the browser then opens. Payments not set up: the button is off
// with its reason and the studio contact. A failed start: a red banner and "Try again".
// A gallery that cannot be restored any more (409): the page is read again.
export function RestoreButton({
  token,
  fee,
  canPay,
  email,
}: {
  token: string;
  fee: string;
  canPay: boolean;
  email?: string;
}) {
  const t = useTranslations("Gallery.closed");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function restore() {
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch(restoreUrl(token), { method: "POST" });
      if (response.ok) {
        const body = (await response.json()) as { url?: unknown };
        if (typeof body.url === "string") {
          window.location.assign(body.url);
          return;
        }
        setFailed(true);
      } else if (response.status === 409) {
        router.refresh();
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  return (
    <>
      {!canPay && (
        <p
          className={`${styles.banner} ${styles.orderBanner} ${styles.errorBanner}`}
          role="status"
        >
          {t("notConfigured")}
        </p>
      )}
      {failed && (
        <p
          className={`${styles.banner} ${styles.orderBanner} ${styles.errorBanner}`}
          role="alert"
        >
          {t("failed")}
        </p>
      )}
      <button
        type="button"
        className={styles.restoreButton}
        disabled={!canPay || busy}
        aria-describedby={canPay ? undefined : "restore-reason"}
        onClick={() => void restore()}
      >
        {busy ? t("busy") : t(failed ? "retry" : "button", { fee })}
      </button>
      {!canPay && (
        <p id="restore-reason" className={styles.restoreNote}>
          {t("disabledReason")}
        </p>
      )}
      {canPay && <p className={styles.restoreNote}>{t("stripeNote")}</p>}
      {email !== undefined && (
        <p className={styles.restoreNote}>
          {t("questions")}{" "}
          <a className={styles.helpLink} href={`mailto:${email}`}>
            {t("write")}
          </a>
        </p>
      )}
    </>
  );
}
