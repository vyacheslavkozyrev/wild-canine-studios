"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { ConfirmDialog } from "../content/confirm-dialog";
import { KNOWN_REVIEW_ERRORS } from "./review-dialog-data";
import { publishReviewRequest } from "./review-requests";

// The confirmation before a review is published (F-22 AC-024, screen 13): it names the review,
// says it is shown as written and cannot be edited. Nothing is published until Publish; Cancel,
// Escape or the dimmed page closes it. A second press while the call runs sends nothing.
export function PublishReviewDialog({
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
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const confirm = async () => {
    if (busy.current) return;
    busy.current = true;
    const outcome = await publishReviewRequest(id);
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
      title={t("publishDialog.title")}
      text={t("publishDialog.text")}
      cancelLabel={t("cancel")}
      confirmLabel={t("publishDialog.confirm")}
      tone="primary"
      error={error}
      onCancel={onCancel}
      onConfirm={() => void confirm()}
    >
      <p>{summary}</p>
    </ConfirmDialog>
  );
}
