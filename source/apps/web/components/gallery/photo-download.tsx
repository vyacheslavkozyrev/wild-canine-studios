"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import styles from "./gallery.module.css";
import { DownloadAll, type ZipView } from "./download-all";
import { PhotoGrid } from "./photo-grid";
import type { GridPhoto } from "./preview-path";

// A change goes through the site's HTTP routes, as the client component may not call `server`.
const downloadUrl = (token: string) =>
  `/api/gallery/${encodeURIComponent(token)}/download`;

type DownloadError = "missing" | "failed";

// The grid of a delivered gallery (F-20 screens 01, 04 and 07; AC-001, AC-009, AC-039,
// AC-040, AC-041). A press asks the site's route for a short-lived link and goes to it; a
// refusal because the gallery changed (403, 409, 410) reloads the page state, a missing
// original is said in a banner above Download all, and any other failure offers to try again. The page stays usable.
export function DeliveredGrid({
  token,
  photos,
  total,
  deliveredIds,
  deliveredCount,
  zip,
  facts,
  children,
}: {
  token: string;
  photos: readonly GridPhoto[];
  total: number;
  deliveredIds: readonly string[];
  deliveredCount: number;
  /** The state of the zip, for the Download all card. */
  zip: ZipView;
  /** The back-up advice card, drawn under Download all. */
  facts: ReactNode;
  /** The "Showing N of M" line and the "Show more photos" link, below the grid. */
  children: ReactNode;
}) {
  const t = useTranslations("Gallery.view.delivered");
  const router = useRouter();
  const [busy, setBusy] = useState<string | undefined>(undefined);
  const [error, setError] = useState<DownloadError | undefined>(undefined);
  const delivered = new Set(deliveredIds);

  async function download(photoId: string) {
    setBusy(photoId);
    setError(undefined);
    try {
      const response = await fetch(downloadUrl(token), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ photoId }),
      });
      if (response.ok) {
        const body = (await response.json()) as { url?: unknown };
        if (typeof body.url === "string") {
          window.location.assign(body.url);
          setBusy(undefined);
          return;
        }
        setError("failed");
      } else if (response.status === 404) {
        setError("missing");
      } else if ([403, 409, 410].includes(response.status)) {
        router.refresh();
      } else {
        setError("failed");
      }
    } catch {
      setError("failed");
    }
    setBusy(undefined);
  }

  return (
    <>
      {error !== undefined && (
        <p
          className={`${styles.banner} ${styles.orderBanner} ${styles.errorBanner}`}
          role="alert"
        >
          {t(error === "missing" ? "missing" : "failed")}
        </p>
      )}
      <DownloadAll token={token} zip={zip} count={deliveredCount} />
      {facts}
      <p className={styles.galleryCount}>
        {t("counter", {
          delivered: deliveredCount,
          rest: total - deliveredCount,
        })}
      </p>
      <PhotoGrid
        token={token}
        photos={photos}
        total={total}
        chosen={delivered}
        failed={false}
        onToggle={() => undefined}
        includedCount={0}
        extraPhotoCents={0}
        mode="delivered"
        download={{ busy, onDownload: (id) => void download(id) }}
      />
      {children}
    </>
  );
}
