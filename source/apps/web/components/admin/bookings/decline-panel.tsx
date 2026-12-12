"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { AdminField } from "../form/field";
import formStyles from "../form/form.module.css";
import { MessageBand } from "../form/message-band";
import { useAdminSave, type Problem } from "../form/use-admin-save";
import styles from "./bookings.module.css";

// "Decline this request" (F-16 AC-015 to AC-018, screens 06 and 07): the
// button opens an inline panel with an optional message (at most 1000
// characters, counted live). A decline whose email or held slot step failed
// is still stored: the notice says what is left to do. The client's message
// is never logged and the notices never name the address.

const MAX_NOTE = 1000;
/** The key of the result notice; there is no control of this name. */
const RESULT = "result";

export function DeclinePanel({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const t = useTranslations("Admin.Bookings.decline");
  const openLabel = useTranslations("Admin.Bookings.state")("decline");
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [done, setDone] = useState(false);
  // The decline is stored though a step after it failed.
  const [stored, setStored] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);

  const saving = useAdminSave<unknown>({
    url: `/api/admin/bookings/${encodeURIComponent(bookingId)}/decline`,
    method: "POST",
    fields: ["note", RESULT],
    refusedStatuses: [502, 503],
    onSaved: () => {
      setNote("");
      setDone(true);
      setOpen(false);
      router.refresh();
    },
    refusals: (reply): readonly Problem[] => {
      const code = String(reply.error);
      const result = (message: string): Problem[] => [
        { field: RESULT, message },
      ];
      switch (code) {
        case "too_long":
          return [{ field: "note", message: t("tooLong") }];
        case "transition_not_allowed":
          return result(t("notAllowed"));
        case "not_found":
          return result(t("notFound"));
        case "email_not_sent":
          setStored(true);
          setNote("");
          return result(t("emailNotSent"));
        case "slot_not_freed":
          setStored(true);
          setNote("");
          return result(
            reply.emailSent === true
              ? t("slotNotFreedEmailSent")
              : t("slotNotFreedEmailNotSent"),
          );
        default:
          return result(t("failed"));
      }
    },
  });

  const result = saving.fieldErrors[RESULT];

  if (done) {
    return (
      <div className={styles.action} aria-live="polite">
        <MessageBand tone="success">{t("declined")}</MessageBand>
      </div>
    );
  }
  if (stored && result !== undefined) {
    return (
      <div className={styles.action}>
        <MessageBand tone="error">{result}</MessageBand>
        <button
          type="button"
          className={formStyles.secondary}
          onClick={() => router.refresh()}
        >
          {t("showState")}
        </button>
      </div>
    );
  }
  if (!open) {
    return (
      <div className={styles.action}>
        <button
          ref={opener}
          type="button"
          className={formStyles.danger}
          onClick={() => setOpen(true)}
        >
          {openLabel}
        </button>
      </div>
    );
  }

  return (
    <section className={styles.changeForm}>
      <h3 className={styles.sectionTitle}>{t("title")}</h3>
      <p className={styles.muted}>{t("lead")}</p>
      <form
        className={styles.changeFields}
        aria-label={t("title")}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (saving.saving) return;
          void saving.save(note === "" ? {} : { note });
        }}
      >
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
              rows={4}
              maxLength={MAX_NOTE}
              autoFocus
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          )}
        </AdminField>
        <div className={styles.changeFooter}>
          <button
            type="submit"
            className={`${formStyles.danger} ${formStyles.dangerSolid}`}
            disabled={saving.saving}
          >
            {saving.saving ? t("sending") : t("submit")}
          </button>
          <button
            type="button"
            className={styles.cancel}
            onClick={() => {
              setOpen(false);
              setNote("");
              requestAnimationFrame(() => opener.current?.focus());
            }}
          >
            {t("cancel")}
          </button>
        </div>
        <div aria-live="polite">
          {result !== undefined ? (
            <MessageBand tone="error">{result}</MessageBand>
          ) : null}
          {saving.state === "failed" ? (
            <MessageBand tone="error">{t("failed")}</MessageBand>
          ) : null}
        </div>
      </form>
    </section>
  );
}
