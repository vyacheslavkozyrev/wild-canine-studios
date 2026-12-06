"use client";

import { LEGAL_REVIEW_STATES, type LegalReview } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useState } from "react";
import formStyles from "../form/form.module.css";
import { useAdminSave } from "../form/use-admin-save";
import { ConfirmDialog } from "./confirm-dialog";

// The publish confirmation (F-08 AC-037, AC-038; screen 18): the legal
// review is chosen here, "Still under legal review" selected at first, and
// sent to `publishPolicy`'s route; a refusal stays in the dialog.

export function PublishDialog(props: {
  /** The draft's address under `/api/admin/content/policies/`. */
  readonly url: string;
  readonly version: string;
  readonly policyName: string;
  /** The published version the draft retires, if there is one. */
  readonly published: string | null;
  readonly onCancel: () => void;
  readonly onPublished: () => void;
}) {
  const t = useTranslations("Admin.Policies");
  const [legalReview, setLegalReview] = useState<LegalReview>("pending");
  const publishing = useAdminSave({
    url: `${props.url}/publish`,
    method: "POST",
    fields: [],
    onSaved: props.onPublished,
  });

  return (
    <ConfirmDialog
      title={t("publishTitle", {
        version: props.version,
        policy: props.policyName,
      })}
      text={
        props.published === null
          ? t("publishTextFirst")
          : t("publishText", { published: props.published })
      }
      cancelLabel={t("cancel")}
      confirmLabel={t("publishConfirm")}
      tone="primary"
      error={publishing.formError}
      onCancel={props.onCancel}
      onConfirm={() => {
        if (!publishing.saving) void publishing.save({ legalReview });
      }}
    >
      <fieldset className={formStyles.choices}>
        <legend className={formStyles.choicesLegend}>{t("legalReview")}</legend>
        {LEGAL_REVIEW_STATES.map((state) => (
          <label key={state} className={formStyles.choice}>
            <input
              type="radio"
              name="legalReview"
              value={state}
              checked={legalReview === state}
              onChange={() => setLegalReview(state)}
            />
            {t(`choice.${state}`)}
          </label>
        ))}
      </fieldset>
    </ConfirmDialog>
  );
}
