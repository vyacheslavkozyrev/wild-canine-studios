"use client";

import { useTranslations } from "next-intl";
import { ConfirmDialog } from "../content/confirm-dialog";

// The confirmation before a photo is removed (F-17 AC-037, AC-043; screen 05):
// it names the one photo, nothing is removed until Remove photo, Escape or
// Cancel closes it, and focus returns to the photo's Remove button.
export function RemoveDialog({
  fileName,
  onCancel,
  onConfirm,
}: {
  fileName: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const t = useTranslations("Admin.Photos.list.removeDialog");
  return (
    <ConfirmDialog
      title={t("title", { name: fileName })}
      text={t("text")}
      cancelLabel={t("cancel")}
      confirmLabel={t("confirm")}
      tone="danger"
      error={null}
      onCancel={onCancel}
      onConfirm={onConfirm}
    >
      <p>{t("note")}</p>
    </ConfirmDialog>
  );
}
