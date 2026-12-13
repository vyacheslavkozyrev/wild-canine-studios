"use client";

import { useTranslations } from "next-intl";
import type { UploadItem } from "../../../lib/photo-upload";
import styles from "./photos.module.css";

const MB = 1024 * 1024;

function megabytes(bytes: number): string {
  return (bytes / MB).toFixed(1);
}

// The rows of the files being uploaded (F-17 AC-011, AC-012; screens 02, 10):
// a status pill, a progress bar, Retry where it can work, and Remove on every
// row that is not done (a file being sent is stopped).
export function UploadRows({
  items,
  onRetry,
  onRemove,
}: {
  items: readonly UploadItem[];
  onRetry: (id: number) => void;
  onRemove: (id: number) => void;
}) {
  const t = useTranslations("Admin.Photos.upload");
  return (
    <ul className={styles.rows} aria-label={t("list")}>
      {items.map((item) => {
        const percent =
          item.file.size === 0
            ? 0
            : Math.floor((item.sentBytes / item.file.size) * 100);
        const size = megabytes(item.file.size);
        return (
          <li key={item.id} className={styles.row}>
            <span className={styles.rowName}>{item.file.name}</span>
            <span className={styles.rowSize}>{t("size", { size })}</span>
            <span className={`${styles.pill} ${styles[`pill_${item.status}`]}`}>
              {t(`status.${item.status}`)}
            </span>
            <span className={styles.rowDetail}>
              {item.status === "uploading" ? (
                <>
                  <progress
                    className={styles.bar}
                    max={100}
                    value={percent}
                    aria-label={t("progressLabel", { name: item.file.name })}
                  />
                  <span>
                    {t("progress", {
                      percent,
                      sent: megabytes(item.sentBytes),
                      size,
                    })}
                  </span>
                </>
              ) : null}
              {item.status === "waiting" ? t("waitingNote") : null}
              {item.status === "failed" ? (
                <span className={styles.failedNote}>{t("failedNote")}</span>
              ) : null}
            </span>
            <span className={styles.rowActions}>
              {item.status === "failed" ? (
                <button
                  type="button"
                  className={styles.retry}
                  aria-label={t("retryLabel", { name: item.file.name })}
                  onClick={() => onRetry(item.id)}
                >
                  {t("retry")}
                </button>
              ) : null}
              {item.status !== "done" ? (
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={t("removeLabel", { name: item.file.name })}
                  onClick={() => onRemove(item.id)}
                >
                  {t("remove")}
                </button>
              ) : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
