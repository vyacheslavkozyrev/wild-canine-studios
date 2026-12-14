"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, type KeyboardEvent } from "react";
import styles from "./gallery.module.css";
import { previewPath, type GridPhoto } from "./preview-path";

const FOCUSABLE = "button:not(:disabled)";

// One preview larger (F-18 screen 15; AC-031, AC-032): a modal dialog named "Photo N of M"
// with Previous, Next and Close; Escape closes it, Tab stays inside it and the focus returns
// to the photo that opened it. It steps through the loaded photos. There is no download
// button, no select control and no price: the image is the watermarked preview only.
export function PhotoViewer({
  photos,
  index,
  total,
  token,
  onIndex,
  onClose,
}: {
  photos: readonly GridPhoto[];
  index: number;
  total: number;
  token: string;
  onIndex: (index: number) => void;
  onClose: () => void;
}) {
  const t = useTranslations("Gallery.view");
  const locale = useLocale();
  const dialog = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const photo = photos[index];

  useEffect(() => {
    close.current?.focus();
  }, []);

  // A button disabled at the first or the last photo drops the focus: it goes to Close.
  useEffect(() => {
    const active = document.activeElement;
    if (active === null || !dialog.current?.contains(active))
      close.current?.focus();
  }, [index]);

  if (photo === undefined) return null;
  const label = t("viewer.label", { number: index + 1, total });

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key === "ArrowLeft" && index > 0) onIndex(index - 1);
    if (event.key === "ArrowRight" && index < photos.length - 1)
      onIndex(index + 1);
    if (event.key !== "Tab" || dialog.current === null) return;
    const items = [...dialog.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = items[0];
    const last = items.at(-1);
    if (first === undefined || last === undefined) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className={styles.viewerBackdrop}>
      <div
        ref={dialog}
        className={styles.viewer}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onKeyDown={onKeyDown}
      >
        <button
          ref={close}
          type="button"
          className={styles.viewerClose}
          onClick={onClose}
        >
          {t("viewer.close")}
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element -- the preview comes from the cookie-checked route and is already sized and watermarked */}
        <img
          className={styles.viewerImage}
          src={previewPath(locale, token, photo.id)}
          alt={label}
          width={photo.width}
          height={photo.height}
        />
        <p className={styles.viewerCount} aria-live="polite">
          {label}
        </p>
        <div className={styles.viewerNav}>
          <button
            type="button"
            className={styles.viewerButton}
            disabled={index === 0}
            onClick={() => onIndex(index - 1)}
          >
            {t("viewer.previous")}
          </button>
          <button
            type="button"
            className={styles.viewerButton}
            disabled={index >= photos.length - 1}
            onClick={() => onIndex(index + 1)}
          >
            {t("viewer.next")}
          </button>
        </div>
      </div>
    </div>
  );
}
