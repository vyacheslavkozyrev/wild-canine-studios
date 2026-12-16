"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import styles from "./gallery.module.css";

// A change goes through the site's HTTP routes, as the client component may not call `server`.
const zipUrl = (token: string) =>
  `/api/gallery/${encodeURIComponent(token)}/download-zip`;

/** While the zip is being prepared the page asks again every 5 seconds, for about 5 minutes. */
export const ZIP_REFRESH_MS = 5000;
export const ZIP_REFRESH_LIMIT = 60;

export type ZipView = {
  state: "none" | "preparing" | "ready" | "failed";
  sizeBytes?: number | undefined;
};

/** "412 MB" (decimal megabytes), or "1.2 GB" from a gigabyte up. */
export function formatSize(bytes: number, locale: string): string {
  if (bytes >= 1e9)
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(bytes / 1e9)} GB`;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.max(1, bytes / 1e6))} MB`;
}

// The Download all card of a delivered gallery (F-20 screens 01, 02, 03 and 06; AC-019,
// AC-020, AC-022, AC-037, AC-041). Ready: a button that asks the route for a link and goes
// to it. Preparing: a pill, a Refresh button and a bounded self-refresh. Failed: plain
// words and the studio contact, no button. Not started (`none`): a plain notice to write to
// the studio.
export function DownloadAll({
  token,
  zip,
  count,
}: {
  token: string;
  zip: ZipView;
  count: number;
}) {
  const t = useTranslations("Gallery.view.delivered.all");
  const locale = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (zip.state !== "preparing") return;
    let ticks = 0;
    const timer = setInterval(() => {
      ticks += 1;
      router.refresh();
      if (ticks >= ZIP_REFRESH_LIMIT) clearInterval(timer);
    }, ZIP_REFRESH_MS);
    return () => clearInterval(timer);
  }, [zip.state, router]);

  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch(zipUrl(token), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      if (response.ok) {
        const body = (await response.json()) as { url?: unknown };
        if (typeof body.url === "string") {
          window.location.assign(body.url);
          setBusy(false);
          return;
        }
        setFailed(true);
      } else if ([403, 409, 410].includes(response.status)) {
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
    <div className={styles.facts}>
      <p className={styles.factsHead}>{t("title")}</p>
      <p className={styles.factsText}>{t("text", { count })}</p>
      {zip.state === "ready" && (
        <>
          {failed && (
            <p
              className={`${styles.banner} ${styles.orderBanner} ${styles.errorBanner}`}
              role="alert"
            >
              {t("error")}
            </p>
          )}
          <button
            type="button"
            className={styles.zipButton}
            disabled={busy}
            onClick={() => void download()}
          >
            {busy
              ? t("preparingLink")
              : t("button", {
                  size:
                    zip.sizeBytes === undefined
                      ? ""
                      : formatSize(zip.sizeBytes, locale),
                })}
          </button>
          <p className={styles.factsText}>{t("linkNote")}</p>
        </>
      )}
      {zip.state === "preparing" && (
        <>
          <p className={styles.zipStatus}>
            <span className={`${styles.pill} ${styles.pillWorking}`}>
              {t("pillPreparing")}
            </span>
            {t("preparing")}
          </p>
          <button
            type="button"
            className={styles.downloadButton}
            onClick={() => router.refresh()}
          >
            {t("refresh")}
          </button>
          <p className={styles.factsText}>{t("oneByOne")}</p>
        </>
      )}
      {zip.state === "none" && (
        <p className={styles.zipStatus} role="status">
          {t("notStarted")}
        </p>
      )}
      {zip.state === "failed" && (
        <p className={styles.zipStatus} role="alert">
          <span className={`${styles.pill} ${styles.pillFailed}`}>
            {t("pillFailed")}
          </span>
          {t("failed")}
        </p>
      )}
    </div>
  );
}
