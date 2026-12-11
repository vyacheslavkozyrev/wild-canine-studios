"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { Prose } from "../prose/prose";
import styles from "./release-section.module.css";

// The full text of the session rules or the photo release over the form
// (F-15 AC-007, screen 06): the version and Close, the text scrolling inside
// the box. The form below keeps its values; Escape or Close returns to it and
// gives focus back to the link that opened the dialog.
export function ReleaseTextDialog({
  title,
  version,
  body,
  onClose,
}: {
  title: string;
  version: string;
  /** Markdown, in the page's language. */
  body: string;
  onClose: () => void;
}) {
  const t = useTranslations("Booking.release");
  const closeButton = useRef<HTMLButtonElement | null>(null);

  // No scroll behind the dialog; focus goes in when it opens.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  // The only controls are the scroll box and Close: Tab stays between them.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const controls = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>("[tabindex], button"),
    );
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  return (
    <div className={styles.overlay}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="release-dialog-title"
        className={styles.dialog}
        onKeyDown={onKeyDown}
      >
        <div className={styles.dialogHead}>
          <div>
            <h2 id="release-dialog-title" className={styles.dialogTitle}>
              {title}
            </h2>
            <p className={styles.dialogVersion}>{t("version", { version })}</p>
          </div>
          <button
            ref={closeButton}
            type="button"
            className={styles.close}
            onClick={onClose}
          >
            {t("close")}
          </button>
        </div>
        <div
          className={styles.dialogText}
          tabIndex={0}
          role="region"
          aria-labelledby="release-dialog-title"
        >
          <Prose markdown={body} />
        </div>
        <p className={styles.dialogNote}>{t("dialogNote")}</p>
      </div>
    </div>
  );
}
