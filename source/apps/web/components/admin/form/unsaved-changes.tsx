"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import styles from "./form.module.css";

// Leaving an admin form with unsaved edits (F-08 AC-050, screens decision 5):
// the Back link, a navigation entry, "View site" and "Sign out" first ask
// "Leave without saving?" with "Leave" and "Stay"; with no unsaved edits
// nothing is asked. Closing or reloading the tab gets the browser's own
// prompt (`beforeunload`). The frame holds the provider; a form reports its
// state with `useUnsavedChanges(dirty)`.

type LeaveGuard = {
  isDirty: () => boolean;
  /** Each form reports under its own key, so one clean form never hides another's edits. */
  setDirty: (key: string, dirty: boolean) => void;
  /** Runs `proceed` at once when nothing is unsaved, otherwise after "Leave". */
  confirmLeave: (proceed: () => void) => void;
};

const LeaveGuardContext = createContext<LeaveGuard | null>(null);

type Pending = { proceed: () => void; returnFocus: Element | null };

export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const dirty = useRef(new Set<string>());
  const [pending, setPending] = useState<Pending | null>(null);

  useEffect(() => {
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (dirty.current.size > 0) event.preventDefault();
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  const guard = useMemo<LeaveGuard>(
    () => ({
      isDirty: () => dirty.current.size > 0,
      setDirty: (key, value) => {
        if (value) dirty.current.add(key);
        else dirty.current.delete(key);
      },
      confirmLeave: (proceed) => {
        if (dirty.current.size === 0) proceed();
        else setPending({ proceed, returnFocus: document.activeElement });
      },
    }),
    [],
  );

  function close(leave: boolean) {
    if (pending === null) return;
    setPending(null);
    if (pending.returnFocus instanceof HTMLElement) pending.returnFocus.focus();
    if (leave) {
      dirty.current.clear();
      pending.proceed();
    }
  }

  return (
    <LeaveGuardContext.Provider value={guard}>
      {children}
      {pending && <LeaveDialog onClose={close} />}
    </LeaveGuardContext.Provider>
  );
}

/** Reports whether the form has unsaved edits; clean again when it unmounts. */
export function useUnsavedChanges(dirty: boolean): void {
  const guard = useContext(LeaveGuardContext);
  const key = useId();
  useEffect(() => {
    if (guard === null) return;
    guard.setDirty(key, dirty);
    return () => guard.setDirty(key, false);
  }, [guard, key, dirty]);
}

/** Runs `proceed` once leaving is confirmed (at once outside the frame). */
export function useConfirmLeave(): (proceed: () => void) => void {
  const guard = useContext(LeaveGuardContext);
  return useCallback(
    (proceed: () => void) =>
      guard === null ? proceed() : guard.confirmLeave(proceed),
    [guard],
  );
}

/** A link of the admin area that asks before leaving unsaved edits. */
export function LeaveLink({
  onClick: onLinkClick,
  ...props
}: ComponentProps<typeof Link>) {
  const guard = useContext(LeaveGuardContext);
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    onLinkClick?.(event);
    if (event.defaultPrevented) return;
    const newTab =
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey;
    if (guard === null || newTab || !guard.isDirty()) return;
    // Not followed, and not seen by the phone menu, until "Leave".
    event.preventDefault();
    event.stopPropagation();
    const anchor = event.currentTarget;
    guard.confirmLeave(() => anchor.click());
  }
  return <Link {...props} onClick={onClick} />;
}

function LeaveDialog({ onClose }: { onClose: (leave: boolean) => void }) {
  const t = useTranslations("Admin.Unsaved");
  const id = useId();
  const stay = useRef<HTMLButtonElement>(null);
  const leave = useRef<HTMLButtonElement>(null);

  useEffect(() => stay.current?.focus(), []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      // The phone menu's own Escape must not see it.
      event.stopPropagation();
      onClose(false);
    } else if (event.key === "Tab") {
      event.preventDefault();
      const next =
        document.activeElement === stay.current ? leave.current : stay.current;
      next?.focus();
    }
  }

  return (
    <>
      <div className={styles.scrim} onClick={() => onClose(false)} />
      <div
        className={styles.dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-text`}
        onKeyDown={onKeyDown}
      >
        <h2 id={`${id}-title`} className={styles.dialogTitle}>
          {t("title")}
        </h2>
        <p id={`${id}-text`}>{t("text")}</p>
        <div className={styles.dialogActions}>
          <button
            ref={stay}
            type="button"
            className={styles.secondary}
            onClick={() => onClose(false)}
          >
            {t("stay")}
          </button>
          <button
            ref={leave}
            type="button"
            className={styles.primary}
            onClick={() => onClose(true)}
          >
            {t("leave")}
          </button>
        </div>
      </div>
    </>
  );
}
