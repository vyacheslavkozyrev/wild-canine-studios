"use client";

import { useTranslations } from "next-intl";
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import styles from "./header.module.css";
import { mainNavigationId } from "./nav-links";

// The phone and tablet menu (F-05 AC-010, AC-011; screens 05, 06, 08): below
// 1024 px a "Menu" button shows and hides the navigation and "Book a session",
// with the page under the open menu dimmed. The menu's links are server-rendered
// children, so they are in the HTML with the menu closed (AC-012); only opening
// and closing needs this component. From 1024 px the button and the dimmed page
// are hidden and the children sit in the header line (header.module.css).
export function MenuButton({ children }: { children: ReactNode }) {
  const t = useTranslations("Header");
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

  // Following a link of the open menu closes it.
  function onPanelClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target instanceof Element && event.target.closest("a")) {
      setOpen(false);
    }
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className={styles.menuButton}
        aria-expanded={open}
        aria-controls={mainNavigationId}
        onClick={() => setOpen(!open)}
      >
        {open ? t("menuClose") : t("menuOpen")}
      </button>
      <div
        className={open ? `${styles.panel} ${styles.open}` : styles.panel}
        onClick={onPanelClick}
      >
        {children}
      </div>
      {open && (
        <div className={styles.backdrop} onClick={closeAndReturnFocus} />
      )}
    </>
  );
}
