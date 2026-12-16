"use client";

import { useTranslations } from "next-intl";
import styles from "./gallery.module.css";

/** What the grid hands each Download button (F-20 screens 01 and 04). */
export interface DownloadHandlers {
  /** The photo whose link is being made now, if any. */
  readonly busy: string | undefined;
  readonly onDownload: (photoId: string) => void;
}

// The Download button of a delivered photo (F-20 AC-001, AC-042): 44 px high, named for its
// photo ("Download photo 3 of 40"); the link is made when it is pressed (AC-003).
export function PhotoDownload({
  photoId,
  number,
  total,
  busy,
  onDownload,
}: DownloadHandlers & {
  photoId: string;
  number: number;
  total: number;
}) {
  const t = useTranslations("Gallery.view.delivered");
  return (
    <button
      type="button"
      className={styles.downloadButton}
      aria-label={t("downloadPhoto", { number, total })}
      disabled={busy !== undefined}
      onClick={() => onDownload(photoId)}
    >
      {busy === photoId ? t("preparing") : t("download")}
    </button>
  );
}
