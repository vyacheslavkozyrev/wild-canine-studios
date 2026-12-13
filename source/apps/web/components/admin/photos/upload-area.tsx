"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type DragEvent } from "react";
import {
  createUploader,
  type SkippedFile,
  type Uploader,
  type UploadItem,
} from "../../../lib/photo-upload";
import styles from "./photos.module.css";
import { UploadRows } from "./upload-rows";

interface Skipped {
  readonly files: readonly SkippedFile[];
  readonly taken: number;
}

// The upload area of the Photos page (F-17 AC-009, AC-011, AC-012; screens 01,
// 02, 04, 10): the drop area with Choose files, the notice of skipped files,
// the summary line and the rows. The engine does the work; this only shows it.
export function UploadArea({
  bookingId,
  onUploaded,
}: {
  bookingId: string;
  onUploaded?: () => void;
}) {
  const t = useTranslations("Admin.Photos.upload");
  const [items, setItems] = useState<readonly UploadItem[]>([]);
  const [skipped, setSkipped] = useState<Skipped | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const uploader = useRef<Uploader | null>(null);
  useEffect(() => {
    uploader.current = createUploader({ bookingId, onChange: setItems });
    return () => {
      uploader.current = null;
    };
  }, [bookingId]);

  const done = items.filter((item) => item.status === "done").length;
  const doneBefore = useRef(0);
  useEffect(() => {
    // A file finished: the list shows its row (F-17 AC-030).
    if (done > doneBefore.current) onUploaded?.();
    doneBefore.current = done;
  }, [done, onUploaded]);

  const add = (list: FileList | null) => {
    if (list === null || uploader.current === null) return;
    const files = Array.from(list);
    if (files.length === 0) return;
    const left = uploader.current.add(files);
    setSkipped(
      left.length === 0
        ? null
        : { files: left, taken: files.length - left.length },
    );
  };
  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setOver(false);
    add(event.dataTransfer.files);
  };

  const count = (status: UploadItem["status"]) =>
    items.filter((item) => item.status === status).length;
  const names = (reason: SkippedFile["reason"]) =>
    skipped?.files
      .filter((file) => file.reason === reason)
      .map((file) => file.name)
      .join(", ") ?? "";

  return (
    <>
      <div
        className={`${styles.drop} ${over ? styles.dropOver : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
      >
        <div>
          <p className={styles.dropTitle}>
            {t(items.length === 0 ? "dropTitle" : "dropMore")}
          </p>
          {items.length === 0 ? (
            <p className={styles.dropHint}>{t("dropHint")}</p>
          ) : null}
        </div>
        <button
          type="button"
          className={styles.choose}
          onClick={() => input.current?.click()}
        >
          {t("choose")}
        </button>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          onChange={(event) => {
            add(event.target.files);
            event.target.value = "";
          }}
        />
      </div>
      {skipped === null ? null : (
        <section
          className={`${styles.notice} ${styles.noticeWarn}`}
          role="status"
        >
          <h3 className={styles.noticeTitle}>
            {t("skippedTitle", { count: skipped.files.length })}
          </h3>
          <p className={styles.noticeText}>
            {names("unsupported_type") === ""
              ? null
              : `${t("skippedType", { names: names("unsupported_type") })} `}
            {names("empty_file") === ""
              ? null
              : `${t("skippedEmpty", { names: names("empty_file") })} `}
            {skipped.taken > 0
              ? t("skippedRest", { count: skipped.taken })
              : null}
          </p>
          <button
            type="button"
            className={styles.link}
            onClick={() => setSkipped(null)}
          >
            {t("dismiss")}
          </button>
        </section>
      )}
      {items.length === 0 ? null : (
        <>
          <p className={styles.summary}>
            {t("summary", {
              total: items.length,
              done: count("done"),
              uploading: count("uploading"),
              waiting: count("waiting"),
              failed: count("failed"),
            })}
          </p>
          <p className={styles.keepOpen}>{t("keepOpen")}</p>
          <UploadRows
            items={items}
            onRetry={(id) => uploader.current?.retry(id)}
            onRemove={(id) => uploader.current?.remove(id)}
          />
        </>
      )}
    </>
  );
}
