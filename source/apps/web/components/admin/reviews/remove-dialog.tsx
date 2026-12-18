"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { ConfirmDialog } from "../content/confirm-dialog";
import formStyles from "../form/form.module.css";
import { KNOWN_REVIEW_ERRORS, REMOVAL_REASONS } from "./review-dialog-data";
import { removeReviewRequest } from "./review-requests";

// The confirmation before a review is removed (F-22 AC-024, AC-029, screen 12): one of five
// reasons must be chosen, and Remove review stays off, with its reason beside it, until then.
// Cancel, Escape or the dimmed page closes it. A second press while the call runs sends nothing.
export function RemoveReviewDialog({
  id,
  summary,
  onCancel,
  onDone,
}: {
  id: string;
  summary: string;
  onCancel: () => void;
  onDone: () => void;
}) {
  const t = useTranslations("Admin.Reviews");
  const [reason, setReason] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const confirm = async () => {
    if (busy.current || reason === null) return;
    busy.current = true;
    const outcome = await removeReviewRequest(id, reason);
    busy.current = false;
    if (outcome.ok) {
      onDone();
      return;
    }
    setError(
      t(
        `errors.${KNOWN_REVIEW_ERRORS.includes(outcome.code) ? outcome.code : "failed"}`,
      ),
    );
  };

  return (
    <ConfirmDialog
      title={t("removeDialog.title")}
      text={summary}
      cancelLabel={t("cancel")}
      confirmLabel={t("removeDialog.confirm")}
      tone="danger"
      error={error}
      confirmDisabled={reason === null}
      disabledReason={t("removeDialog.needReason")}
      onCancel={onCancel}
      onConfirm={() => void confirm()}
    >
      <fieldset className={formStyles.choices}>
        <legend className={formStyles.choicesLegend}>
          {t("removeDialog.reasonLegend")}
        </legend>
        {REMOVAL_REASONS.map((key) => (
          <label key={key} className={formStyles.choice}>
            <input
              type="radio"
              name="removalReason"
              value={key}
              checked={reason === key}
              onChange={() => setReason(key)}
            />
            {t(`removeDialog.reasons.${key}`)}
          </label>
        ))}
      </fieldset>
      <p>{t("removeDialog.note")}</p>
    </ConfirmDialog>
  );
}
