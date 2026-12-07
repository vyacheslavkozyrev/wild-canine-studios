"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import styles from "./portfolio.module.css";

export type LargerViewPhoto = {
  id: string;
  /** The web-size image address. */
  src: string;
  width: number;
  height: number;
  /** The description in the page's language. */
  alt: string;
  /** The caption in the page's language, possibly empty. */
  caption: string;
};

const FOCUSABLE = "button:not([disabled])";

// The larger view (F-10 AC-015, AC-016, screens 05 and 06): wraps the
// server-rendered grid and turns a click, Enter or Space on a photo link into
// a dialog. Without script the links open the web-size image as before.
export function LargerView({
  photos,
  children,
}: {
  photos: readonly LargerViewPhoto[];
  children: ReactNode;
}) {
  const t = useTranslations("Portfolio");
  const [open, setOpen] = useState<number | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const dialog = useRef<HTMLDivElement | null>(null);
  const closeButton = useRef<HTMLButtonElement | null>(null);

  const openFrom = (target: EventTarget): number | null => {
    if (!(target instanceof Element)) return null;
    const link = target.closest<HTMLElement>("a[data-photo-id]");
    if (link === null) return null;
    const index = photos.findIndex((p) => p.id === link.dataset["photoId"]);
    if (index < 0) return null;
    opener.current = link;
    return index;
  };

  const onClick = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    const index = openFrom(event.target);
    if (index === null) return;
    event.preventDefault();
    setOpen(index);
  };

  // A link answers Enter by itself (as a click); Space is added here.
  const onGridKey = (event: KeyboardEvent) => {
    if (event.key !== " ") return;
    const index = openFrom(event.target);
    if (index === null) return;
    event.preventDefault();
    setOpen(index);
  };

  const close = () => {
    setOpen(null);
    opener.current?.focus();
  };

  // No scroll behind the dialog; focus goes in when it opens.
  const isOpen = open !== null;
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  // A button that leaves (Previous on the first photo) must not strand focus.
  useEffect(() => {
    if (open === null) return;
    if (!dialog.current?.contains(document.activeElement)) {
      closeButton.current?.focus();
    }
  }, [open]);

  const onDialogKey = (event: KeyboardEvent) => {
    if (open === null) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowLeft" && open > 0) {
      setOpen(open - 1);
    } else if (event.key === "ArrowRight" && open < photos.length - 1) {
      setOpen(open + 1);
    } else if (event.key === "Tab") {
      const items = [
        ...(dialog.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []),
      ];
      const first = items[0];
      const last = items[items.length - 1];
      if (first === undefined || last === undefined) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  const photo = open === null ? undefined : photos[open];
  return (
    <>
      <div onClick={onClick} onKeyDown={onGridKey}>
        {children}
      </div>
      {open !== null && photo !== undefined ? (
        <div className={styles.overlay}>
          <div
            ref={dialog}
            role="dialog"
            aria-modal="true"
            aria-label={photo.caption || photo.alt}
            className={styles.dialog}
            onKeyDown={onDialogKey}
          >
            <p className={styles.position} aria-live="polite">
              {t("viewPosition", { current: open + 1, total: photos.length })}
            </p>
            <button
              ref={closeButton}
              type="button"
              className={`${styles.viewButton} ${styles.close}`}
              onClick={close}
            >
              {t("viewClose")}
            </button>
            <div className={styles.viewImage}>
              <Image
                src={photo.src}
                width={photo.width}
                height={photo.height}
                alt={photo.alt}
                unoptimized
                className={styles.viewPhoto}
              />
            </div>
            {open > 0 ? (
              <button
                type="button"
                className={`${styles.viewButton} ${styles.previous}`}
                onClick={() => setOpen(open - 1)}
              >
                {t("viewPrevious")}
              </button>
            ) : null}
            {open < photos.length - 1 ? (
              <button
                type="button"
                className={`${styles.viewButton} ${styles.next}`}
                onClick={() => setOpen(open + 1)}
              >
                {t("viewNext")}
              </button>
            ) : null}
            {photo.caption ? (
              <p className={styles.viewCaption}>{photo.caption}</p>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
