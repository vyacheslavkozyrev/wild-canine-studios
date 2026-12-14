"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { photosPath, retrySessionPreview } from "../../../lib/photo-requests";
import styles from "./photos.module.css";
import { RemoveDialog } from "./remove-dialog";
import {
  usePhotoRefresh,
  type PhotoListData,
  type PhotoListRow,
} from "./use-photo-refresh";

const MB = 1024 * 1024;
const REASONS = [
  "not_an_image",
  "preview_failed",
  "original_missing",
  "artwork_missing",
  "upload_incomplete",
];

// The photos of the session as the server has them (F-17 AC-030 to AC-033,
// AC-035, AC-039; screens 03, 10): counts, a row per photo with its thumbnail
// (the admin-only preview route, ready photos only), the state in words, the
// reason of a failure, Retry preview only where it can work, paging, and the
// banner of a removal that failed. Remove asks first (RemoveDialog, one photo at
// a time); `onRemove` answers whether the photo went. Without `onRemove` the
// list is read-only (the gallery is published): no Remove, no Retry preview.
export function PhotoList({
  bookingId,
  initial,
  pageSize,
  refreshKey,
  onRemove,
  onCounts,
}: {
  bookingId: string;
  initial: PhotoListData;
  pageSize: number;
  refreshKey: number;
  onRemove?: (photoId: string) => Promise<boolean>;
  /** Told the live counts whenever they change (the publish panel follows them). */
  onCounts?: (counts: PhotoListData["counts"]) => void;
}) {
  const t = useTranslations("Admin.Photos");
  const { data, page, setPage, failed, reloadNow } = usePhotoRefresh({
    bookingId,
    initial,
    pageSize,
    refreshKey,
  });
  const [removeFailed, setRemoveFailed] = useState<PhotoListRow | null>(null);
  const [retryFailed, setRetryFailed] = useState(false);
  const [asking, setAsking] = useState<PhotoListRow | null>(null);
  const [removing, setRemoving] = useState(false);
  const summary = useRef<HTMLParagraphElement>(null);
  const { counts, rows } = data;
  useEffect(() => onCounts?.(counts), [counts, onCounts]);
  const pages = Math.max(1, Math.ceil(counts.total / pageSize));

  const remove = async (row: PhotoListRow) => {
    if (onRemove === undefined) return;
    setRemoving(true);
    const removed = await onRemove(row.id);
    setRemoving(false);
    setRemoveFailed(removed ? null : row);
    // The row (and the focused button) is gone: keep the focus in the list.
    if (removed) summary.current?.focus();
  };
  const retryPreview = async (row: PhotoListRow) => {
    const queued = await retrySessionPreview(bookingId, row.id);
    setRetryFailed(!queued);
    if (queued) await reloadNow();
  };

  if (counts.total === 0) return <p className={styles.empty}>{t("empty")}</p>;
  return (
    <section className={styles.list} aria-label={t("list.label")}>
      <p className={styles.summary} ref={summary} tabIndex={-1}>
        {t("list.counts", {
          total: counts.total,
          ready: counts.ready,
          processing: counts.processing,
          uploading: counts.uploading,
          failed: counts.failed,
        })}
      </p>
      <p className={styles.keepOpen}>{t("list.refreshNote")}</p>
      {onRemove === undefined || removeFailed === null ? null : (
        <section
          className={`${styles.notice} ${styles.noticeError}`}
          role="alert"
        >
          <h3 className={styles.noticeTitle}>
            {t("list.removeFailedTitle", { name: removeFailed.fileName })}
          </h3>
          <p className={styles.noticeText}>{t("list.removeFailedText")}</p>
          <button
            type="button"
            className={styles.remove}
            disabled={removing}
            onClick={() => void remove(removeFailed)}
          >
            {t("list.removeAgain")}
          </button>
        </section>
      )}
      {failed || retryFailed ? (
        <p className={styles.failedNote} role="status">
          {t(failed ? "list.refreshFailed" : "list.retryFailed")}
        </p>
      ) : null}
      <ul className={styles.rows}>
        {rows.map((row) => (
          <li key={row.id} className={`${styles.row} ${styles.photoRow}`}>
            {row.state === "ready" ? (
              // eslint-disable-next-line @next/next/no-img-element -- the admin-only preview route is a private, per-request image
              <img
                className={styles.thumb}
                src={`${photosPath(bookingId)}/${encodeURIComponent(row.id)}/preview`}
                alt={t("list.thumb", { name: row.fileName })}
                width={72}
                height={54}
                loading="lazy"
              />
            ) : (
              <span className={styles.thumbEmpty}>{t("list.noPreview")}</span>
            )}
            <span className={styles.rowName}>{row.fileName}</span>
            <span className={styles.rowSize}>
              {t("list.size", { size: (row.sizeBytes / MB).toFixed(1) })}
            </span>
            <span className={`${styles.pill} ${styles[`pill_${row.state}`]}`}>
              {t(`list.status.${row.state}`)}
            </span>
            <span className={styles.rowDetail}>
              {row.state === "processing" ? t("list.processingNote") : null}
              {row.state === "uploading" ? t("list.uploadingNote") : null}
              {row.state === "failed" ? (
                <span className={styles.failedNote}>
                  {row.reason === "preview_failed"
                    ? t("list.previewFailed")
                    : REASONS.includes(row.reason ?? "")
                      ? t(`reason.${row.reason}`)
                      : null}
                </span>
              ) : null}
            </span>
            <span className={styles.rowActions}>
              {row.canRetry && onRemove !== undefined ? (
                <button
                  type="button"
                  className={styles.retry}
                  aria-label={t("list.retryPreviewLabel", {
                    name: row.fileName,
                  })}
                  onClick={() => void retryPreview(row)}
                >
                  {t("list.retryPreview")}
                </button>
              ) : null}
              {onRemove === undefined ? null : (
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={t("list.removeLabel", { name: row.fileName })}
                  disabled={removing}
                  onClick={(event) => {
                    // Safari does not focus a clicked button: the dialog returns here.
                    event.currentTarget.focus();
                    setAsking(row);
                  }}
                >
                  {t("list.remove")}
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {pages > 1 ? (
        <nav className={styles.pager} aria-label={t("list.pages")}>
          <button
            type="button"
            className={styles.choose}
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            {t("list.previous")}
          </button>
          <span>{t("list.page", { page, pages })}</span>
          <button
            type="button"
            className={styles.choose}
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}
          >
            {t("list.next")}
          </button>
        </nav>
      ) : null}
      <p className={styles.keepOpen}>{t("list.originalNote")}</p>
      {asking === null ? null : (
        <RemoveDialog
          fileName={asking.fileName}
          onCancel={() => setAsking(null)}
          onConfirm={() => {
            const row = asking;
            setAsking(null);
            void remove(row);
          }}
        />
      )}
    </section>
  );
}
