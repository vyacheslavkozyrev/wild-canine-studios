"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { changeGalleryPasswordRequest } from "../../../lib/gallery-requests";
import { ConfirmDialog } from "../content/confirm-dialog";
import styles from "./photos.module.css";

const KNOWN_ERRORS = ["closed", "not_configured"];

// The confirmation before the password is changed (F-18 AC-037, AC-038; screen 07): the old
// password stops at once and the client is emailed. Nothing changes until Change password.
export function PasswordDialog({
  bookingId,
  clientName,
  onCancel,
  onChanged,
}: {
  bookingId: string;
  clientName: string;
  onCancel: () => void;
  onChanged: (result: {
    password: string | undefined;
    email: { state: string; reason?: string };
  }) => void;
}) {
  const t = useTranslations("Admin.Photos.gallery");
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const confirm = async () => {
    if (busy.current) return;
    busy.current = true;
    const outcome = await changeGalleryPasswordRequest(bookingId);
    busy.current = false;
    if (outcome.ok) {
      onChanged({
        password: outcome.value.password,
        email: outcome.value.email,
      });
      return;
    }
    setError(
      t(
        `error.${KNOWN_ERRORS.includes(outcome.code) ? outcome.code : "failed"}`,
      ),
    );
  };

  return (
    <ConfirmDialog
      title={t("changeDialog.title")}
      text={t("changeDialog.text")}
      cancelLabel={t("changeDialog.cancel")}
      confirmLabel={t("changeDialog.confirm")}
      tone="primary"
      error={error}
      onCancel={onCancel}
      onConfirm={() => void confirm()}
    >
      <ul className={styles.dialogFacts}>
        <li>{t("changeDialog.signedOut")}</li>
        <li>{t("changeDialog.emailed", { name: clientName })}</li>
        <li>{t("changeDialog.shown")}</li>
      </ul>
    </ConfirmDialog>
  );
}
