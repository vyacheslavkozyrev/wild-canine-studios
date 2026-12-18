"use client";

import { useTranslations } from "next-intl";
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { adminNavigationId } from "./admin-nav";
import styles from "./admin-frame.module.css";

// The phone menu of the admin frame (F-08 AC-017, screens 04 and 05): below
// 1024 px the "Menu" / "Close" button in the top bar shows and hides the panel
// with the navigation, then "View site", the name and "Sign out", with the
// page under it dimmed. Escape, a link or a tap on the dimmed page closes it
// and returns focus to the button. From 1024 px the button and the dimmed page
// are hidden and the navigation is the side column (admin-frame.module.css).
// The top bar is rendered here so the button sits in it, before the panel in
// the keyboard order.
export function AdminMenu({
  bar,
  account,
  waiting = null,
  children,
}: {
  bar: ReactNode;
  account: ReactNode;
  /** Reviews waiting for a check, shown on the closed button (F-22 screen 14). */
  waiting?: number | null;
  children: ReactNode;
}) {
  const t = useTranslations("Admin.Frame");
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  function closeAndReturnFocus() {
    setOpen(false);
    button.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function onPanelClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target instanceof Element && event.target.closest("a")) {
      closeAndReturnFocus();
    }
  }

  return (
    <>
      <header className={styles.topBar}>
        {bar}
        <button
          ref={button}
          type="button"
          className={styles.menuButton}
          aria-expanded={open}
          aria-controls={adminNavigationId}
          onClick={() => setOpen((wasOpen) => !wasOpen)}
        >
          {open
            ? t("close")
            : waiting !== null && waiting > 0
              ? t("menuWaiting", { count: waiting })
              : t("menu")}
        </button>
      </header>
      <div
        className={open ? `${styles.panel} ${styles.open}` : styles.panel}
        onClick={onPanelClick}
      >
        {children}
        {open && <div className={styles.menuAccount}>{account}</div>}
      </div>
      {open && (
        <div className={styles.backdrop} onClick={closeAndReturnFocus} />
      )}
    </>
  );
}
