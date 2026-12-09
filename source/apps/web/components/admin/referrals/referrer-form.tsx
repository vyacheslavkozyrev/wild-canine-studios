"use client";

import type { ReferrerDocument } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorSummary } from "../form/error-summary";
import { fieldId } from "../form/field";
import formStyles from "../form/form.module.css";
import { MessageBand } from "../form/message-band";
import { SaveButton } from "../form/save-button";
import { AdminTextInput } from "../form/text-input";
import { LeaveLink, useUnsavedChanges } from "../form/unsaved-changes";
import { useAdminSave } from "../form/use-admin-save";
import { addedReferrerPath } from "./referral-paths";
import styles from "./referrals.module.css";

// The referrer form of `/admin/referrals/new` (F-13 AC-012, AC-013, AC-015,
// AC-016; screens 04 and 05): name, contact, code, share and Active. Every
// rule is `core`'s, through the admin route; the form shows what it answers
// and keeps the typed values.

export const REFERRERS_URL = "/api/admin/referrals";

/** The form's fields in the order it shows them. */
const FIELDS = ["name", "contact", "code", "sharePercent", "active"] as const;

interface Values {
  readonly name: string;
  readonly contact: string;
  readonly code: string;
  readonly sharePercent: string;
  readonly active: boolean;
}

/** The add form: empty, Active ticked (AC-012). */
const EMPTY: Values = {
  name: "",
  contact: "",
  code: "",
  sharePercent: "",
  active: true,
};

/** The body of a save: the share as a number when it is digits, anything
 * else as typed, for `core` to refuse. */
function bodyOf(values: Values) {
  const share = values.sharePercent.trim();
  return {
    ...values,
    sharePercent: /^\d+$/.test(share) ? Number(share) : values.sharePercent,
  };
}

/** The message key of a refusal on a field (one per `core` code). */
function messageKey(field: string | undefined, code: string): string {
  if (code === "referral_code_duplicate") return "codeDuplicate";
  if (code === "referral_code_invalid") return "codeInvalid";
  if (field === "sharePercent") return "sharePercent";
  return field === "contact" ? "contactRequired" : "nameRequired";
}

export function AddReferrerForm() {
  const router = useRouter();
  const t = useTranslations("Admin");
  const [values, setValues] = useState(EMPTY);
  const saving = useAdminSave<ReferrerDocument>({
    url: REFERRERS_URL,
    method: "POST",
    fields: FIELDS,
    onSaved: (document) => router.push(addedReferrerPath(document.id)),
    refusal: (code, path) => {
      const field = Array.isArray(path) ? String(path[0]) : undefined;
      if (
        field === undefined ||
        !(FIELDS as readonly string[]).includes(field)
      ) {
        return undefined;
      }
      return {
        field,
        message: t(`Referrals.form.errors.${messageKey(field, code)}`),
      };
    },
  });
  const dirty = FIELDS.some((field) => values[field] !== EMPTY[field]);
  useUnsavedChanges(dirty);

  const label = (field: string) => t(`Referrals.form.${field}`);
  const errorLabels = FIELDS.filter(
    (field) => saving.fieldErrors[field] !== undefined,
  ).map(label);
  const text = (
    field: "name" | "contact" | "code" | "sharePercent",
    hint?: string,
  ) => (
    <AdminTextInput
      field={field}
      label={label(field)}
      {...(hint === undefined ? {} : { hint })}
      error={saving.fieldErrors[field]}
      value={values[field]}
      onChange={(value) => setValues((v) => ({ ...v, [field]: value }))}
    />
  );
  const title = t("Referrals.form.title");

  return (
    <>
      <nav aria-label={t("Referrals.breadcrumb")} className={styles.breadcrumb}>
        <LeaveLink href="/admin/referrals">{t("Sections.referrals")}</LeaveLink>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{t("Referrals.new")}</span>
      </nav>
      <h1 className={styles.title}>{title}</h1>
      <form
        className={styles.referrerForm}
        aria-label={title}
        onSubmit={(event) => {
          event.preventDefault();
          // Added: the referrer's page is opening; a second post would be
          // refused as a taken code.
          if (saving.state === "saved") return;
          void saving.save(bodyOf(values));
        }}
      >
        <ErrorSummary labels={errorLabels} />
        {text("name")}
        {text("contact", t("Referrals.form.contactHint"))}
        {text("code", t("Referrals.form.codeHint"))}
        {text("sharePercent", t("Referrals.form.shareHint"))}
        <label className={styles.activeChoice} htmlFor={fieldId("active")}>
          <input
            id={fieldId("active")}
            type="checkbox"
            checked={values.active}
            onChange={(event) =>
              setValues((v) => ({ ...v, active: event.target.checked }))
            }
          />
          {label("active")}
        </label>
        {saving.formError === null ? null : (
          <MessageBand tone="error">{saving.formError}</MessageBand>
        )}
        <div className={styles.referrerFooter}>
          <LeaveLink className={formStyles.back} href="/admin/referrals">
            {label("back")}
          </LeaveLink>
          <SaveButton saving={saving.saving} label={label("create")} />
        </div>
      </form>
    </>
  );
}
