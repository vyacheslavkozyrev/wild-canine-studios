"use client";

import {
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import formStyles from "../form/form.module.css";
import { MessageBand } from "../form/message-band";

// A confirmation over the dimmed page (F-08 screens 17, 18): focus starts on
// the first control (the cancel button, or the chosen option), Tab stays in
// the dialog, Escape or a tap on the dimmed page cancels, and focus returns
// to the control that opened it. A refusal is shown inside the dialog.

/** The dialog's tab stops: its buttons and the chosen option of a group. */
const TAB_STOPS = "button:not(:disabled), input:checked";
const CANDIDATES = `${TAB_STOPS}, input[type="radio"]`;

/** The tab stops in order; a radio group with no chosen option offers its first option. */
function tabStops(root: HTMLElement): HTMLElement[] {
  const seen = new Set<string>();
  return [...root.querySelectorAll<HTMLElement>(CANDIDATES)].filter((el) => {
    if (!(el instanceof HTMLInputElement) || el.type !== "radio") return true;
    if (seen.has(el.name)) return false;
    const chosen = root.querySelector(
      `input[type="radio"][name="${el.name}"]:checked`,
    );
    if (chosen !== null && chosen !== el) return false;
    seen.add(el.name);
    return true;
  });
}

export function ConfirmDialog(props: {
  readonly title: string;
  readonly text: string;
  readonly cancelLabel: string;
  readonly confirmLabel: string;
  readonly tone: "danger" | "primary";
  readonly error: string | null;
  /** The confirm button is off; `disabledReason` says why, beside it. */
  readonly confirmDisabled?: boolean;
  readonly disabledReason?: string;
  readonly children?: ReactNode;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}) {
  const id = useId();
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement;
    if (dialog.current !== null) tabStops(dialog.current)[0]?.focus();
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      // The phone menu's own Escape must not see it.
      event.stopPropagation();
      props.onCancel();
      return;
    }
    if (event.key !== "Tab" || dialog.current === null) return;
    const stops = tabStops(dialog.current);
    const edge = event.shiftKey ? stops[0] : stops.at(-1);
    const wrapTo = event.shiftKey ? stops.at(-1) : stops[0];
    if (
      document.activeElement === edge ||
      !stops.some((s) => s === document.activeElement)
    ) {
      event.preventDefault();
      wrapTo?.focus();
    }
  }

  // On the body, outside the editor's form and above the frame.
  return createPortal(
    <>
      <div className={formStyles.scrim} onClick={props.onCancel} />
      <div
        ref={dialog}
        className={formStyles.dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-text`}
        onKeyDown={onKeyDown}
      >
        <h2 id={`${id}-title`} className={formStyles.dialogTitle}>
          {props.title}
        </h2>
        <p id={`${id}-text`}>{props.text}</p>
        {props.children}
        {props.error === null ? null : (
          <MessageBand tone="error">{props.error}</MessageBand>
        )}
        <div className={formStyles.dialogActions}>
          <button
            type="button"
            className={formStyles.secondary}
            onClick={props.onCancel}
          >
            {props.cancelLabel}
          </button>
          <button
            type="button"
            className={
              props.tone === "danger"
                ? `${formStyles.danger} ${formStyles.dangerSolid}`
                : formStyles.primary
            }
            disabled={props.confirmDisabled === true}
            onClick={props.onConfirm}
          >
            {props.confirmLabel}
          </button>
          {props.confirmDisabled === true &&
            props.disabledReason !== undefined && (
              <p className={formStyles.disabledReason} role="status">
                {props.disabledReason}
              </p>
            )}
        </div>
      </div>
    </>,
    document.body,
  );
}
