"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { AdminField } from "../form/field";
import formStyles from "../form/form.module.css";
import { MessageBand } from "../form/message-band";
import { useAdminSave, type Problem } from "../form/use-admin-save";
import styles from "./bookings.module.css";

// The two cancellations of a confirmed booking (F-16 AC-030 to AC-034,
// screens 08 to 11): each button opens a modal dialog that names its
// consequence (the client's cancel keeps the deposit, the studio's refunds
// it) with an optional note of at most 500 characters. Focus moves into the
// dialog and stays there, Escape or "Keep the booking" close it without a
// request and return focus to the button. A refusal that changed nothing is
// shown inside the dialog; a cancellation that is stored though a later step
// failed is shown on the page. The note and the client's data are never
// logged. The deposit amount is the one in the booking's terms.

const MAX_NOTE = 500;
const RESULT = "result";
const TAB_STOPS = "textarea, button:not(:disabled)";

export type CancelKind = "client" | "studio";

function Dialog({
  kind,
  bookingId,
  depositLabel,
  onClose,
  onStored,
}: {
  kind: CancelKind;
  bookingId: string;
  depositLabel: string;
  onClose: () => void;
  onStored: (message: string, done: boolean) => void;
}) {
  const router = useRouter();
  const t = useTranslations("Admin.Bookings.cancelDialog");
  const id = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    const opener = document.activeElement;
    dialog.current?.querySelector<HTMLElement>(TAB_STOPS)?.focus();
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  const saving = useAdminSave<unknown>({
    url: `/api/admin/bookings/${encodeURIComponent(bookingId)}/cancel-by-${kind}`,
    method: "POST",
    fields: ["note", RESULT],
    refusedStatuses: [502, 503],
    onSaved: () => {
      onStored(t(kind === "studio" ? "studioDone" : "clientDone"), true);
      router.refresh();
    },
    refusals: (reply): readonly Problem[] => {
      const inside = (message: string): Problem[] => [
        { field: RESULT, message },
      ];
      switch (String(reply.error)) {
        case "too_long":
          return [{ field: "note", message: t("tooLong") }];
        case "refund_failed":
          return inside(t("refundFailed"));
        case "no_deposit_to_refund":
          return inside(t("noDepositToRefund"));
        case "transition_not_allowed":
          return inside(t("notAllowed"));
        case "not_found":
          return inside(t("notFound"));
        case "not_configured":
          return inside(t("notConfigured"));
        case "email_not_sent":
        case "slot_not_freed": {
          // The cancellation is stored: the page tells it and the dialog closes.
          const message =
            reply.error === "email_not_sent"
              ? t("emailNotSent")
              : t(
                  reply.emailSent === true
                    ? "slotNotFreedEmailSent"
                    : "slotNotFreedEmailNotSent",
                );
          onStored(message, false);
          return inside(message);
        }
        default:
          return inside(t("failed"));
      }
    },
  });

  const result = saving.fieldErrors[RESULT];

  function close() {
    if (!saving.saving) onClose();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.stopPropagation();
      close();
      return;
    }
    if (event.key !== "Tab" || dialog.current === null) return;
    const stops = [...dialog.current.querySelectorAll<HTMLElement>(TAB_STOPS)];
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

  const studio = kind === "studio";
  return createPortal(
    <>
      <div className={formStyles.scrim} onClick={close} />
      <div
        ref={dialog}
        className={formStyles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        onKeyDown={onKeyDown}
      >
        <h2 id={`${id}-title`} className={formStyles.dialogTitle}>
          {t(studio ? "studioTitle" : "clientTitle")}
        </h2>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (saving.saving) return;
            void saving.save(note === "" ? {} : { note });
          }}
        >
          <p>
            <strong>
              {t(studio ? "studioConsequence" : "clientConsequence", {
                amount: depositLabel,
              })}
            </strong>
          </p>
          <p>{t(studio ? "studioEmail" : "clientEmail")}</p>
          <AdminField
            field="note"
            label={t("note")}
            optional
            error={saving.fieldErrors.note}
            note={t("counter", { count: note.length })}
          >
            {(control) => (
              <textarea
                {...control}
                rows={3}
                maxLength={MAX_NOTE}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            )}
          </AdminField>
          <div aria-live="polite">
            {result !== undefined ? (
              <MessageBand tone="error">{result}</MessageBand>
            ) : null}
            {saving.state === "failed" ? (
              <MessageBand tone="error">{t("failed")}</MessageBand>
            ) : null}
          </div>
          <div className={formStyles.dialogActions}>
            <button
              type="button"
              className={formStyles.secondary}
              onClick={close}
            >
              {t("keep")}
            </button>
            <button
              type="submit"
              className={
                studio
                  ? `${formStyles.danger} ${formStyles.dangerSolid}`
                  : formStyles.primary
              }
              disabled={saving.saving}
            >
              {saving.saving
                ? t(studio ? "studioSending" : "clientSending")
                : t(studio ? "studioSubmit" : "clientSubmit")}
            </button>
          </div>
        </form>
      </div>
    </>,
    document.body,
  );
}

export function CancelDialog({
  kind,
  bookingId,
  depositLabel,
  retry = false,
  paymentsConfigured = true,
}: {
  kind: CancelKind;
  bookingId: string;
  /** The deposit as the booking's terms hold it, formatted by the server. */
  depositLabel: string;
  /** A refund failed before: the studio button says "Try the refund again…". */
  retry?: boolean;
  paymentsConfigured?: boolean;
}) {
  const router = useRouter();
  const t = useTranslations("Admin.Bookings.cancelDialog");
  const state = useTranslations("Admin.Bookings.state");
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState<{
    message: string;
    done: boolean;
  } | null>(null);
  const studio = kind === "studio";

  if (outcome !== null) {
    return (
      <div className={styles.action} aria-live="polite">
        <MessageBand tone={outcome.done ? "success" : "error"}>
          {outcome.message}
        </MessageBand>
        {outcome.done ? null : (
          <button
            type="button"
            className={formStyles.secondary}
            onClick={() => router.refresh()}
          >
            {t("showState")}
          </button>
        )}
      </div>
    );
  }
  if (studio && !paymentsConfigured) {
    return (
      <div className={styles.action}>
        <button
          type="button"
          className={styles.disabled}
          disabled
          aria-describedby={`${bookingId}-studio-reason`}
        >
          {retry ? state("retryRefund") : state("cancelByStudio")}
        </button>
        <p id={`${bookingId}-studio-reason`} className={styles.reason}>
          {t("studioDisabledReason")}
        </p>
      </div>
    );
  }
  return (
    <div className={styles.action}>
      <button
        type="button"
        className={studio ? formStyles.danger : formStyles.secondary}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {studio && retry
          ? state("retryRefund")
          : state(studio ? "cancelByStudio" : "cancelByClient")}
      </button>
      {open ? (
        <Dialog
          kind={kind}
          bookingId={bookingId}
          depositLabel={depositLabel}
          onClose={() => setOpen(false)}
          onStored={(message, done) => {
            setOutcome({ message, done });
            setOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}
