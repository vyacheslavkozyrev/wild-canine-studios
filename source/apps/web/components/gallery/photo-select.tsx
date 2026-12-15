"use client";

import { useTranslations } from "next-intl";
import styles from "./gallery.module.css";

// The select control of a preview (F-19 screens 01 and 14; AC-001, AC-047): a 44 px square at
// the top-left of the photo, pressed when the photo is chosen. Its name says which photo it
// chooses; the state is `aria-pressed`, so a screen reader hears "pressed" and not a new name.
export function PhotoSelect({
  number,
  total,
  selected,
  disabled = false,
  onToggle,
}: {
  number: number;
  total: number;
  selected: boolean;
  /** Payment received, the order not yet final: drawn as it was, not changeable (screen 06). */
  disabled?: boolean;
  onToggle: () => void;
}) {
  const t = useTranslations("Gallery.view");
  return (
    <button
      type="button"
      className={styles.selectControl}
      aria-pressed={selected}
      disabled={disabled}
      aria-label={t("selectPhoto", { number, total })}
      onClick={onToggle}
    >
      <svg
        className={styles.selectMark}
        viewBox="0 0 16 16"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M3 8.5l3.2 3L13 4.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
