"use client";

import type { ReferrerDocument } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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

// The referrer form of `/admin/referrals/new` and of a referrer's page (F-13
// AC-012 to AC-016; screens 04 to 07): name, contact, code, share and Active.
// Every rule is `core`'s, through the admin route; the form shows what it
// answers and keeps the typed values.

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

const valuesOf = (referrer: ReferrerDocument): Values => ({
  name: referrer.name,
  contact: referrer.contact,
  code: referrer.code,
  sharePercent: String(referrer.sharePercent),
  active: referrer.active,
});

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

/** The add page at `/admin/referrals/new`: the empty form under its title. */
export function AddReferrerForm() {
  const t = useTranslations("Admin");
  const title = t("Referrals.form.title");
  return (
    <>
      <nav aria-label={t("Referrals.breadcrumb")} className={styles.breadcrumb}>
        <LeaveLink href="/admin/referrals">{t("Sections.referrals")}</LeaveLink>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{t("Referrals.new")}</span>
      </nav>
      <h1 className={styles.title}>{title}</h1>
      <ReferrerForm label={title} />
    </>
  );
}

/**
 * The form of a referrer: empty to add one (a saved referrer opens its page),
 * filled with `referrer` to edit it (AC-014). `added` right after the add says
 * so once.
 */
export function ReferrerForm({
  referrer,
  label: formLabel,
  added = false,
}: {
  referrer?: ReferrerDocument;
  label: string;
  added?: boolean;
}) {
  const router = useRouter();
  const t = useTranslations("Admin");
  const [saved, setSaved] = useState<Values>(
    referrer === undefined ? EMPTY : valuesOf(referrer),
  );
  const [values, setValues] = useState(saved);
  const edit = referrer !== undefined;
  useEffect(() => {
    if (added) window.history.replaceState(null, "", window.location.pathname);
  }, [added]);
  const saving = useAdminSave<ReferrerDocument>({
    url: edit
      ? `${REFERRERS_URL}/${encodeURIComponent(referrer.id)}`
      : REFERRERS_URL,
    method: edit ? "PUT" : "POST",
    fields: FIELDS,
    onSaved: (document) => {
      if (edit) {
        const stored = valuesOf(document);
        setSaved(stored);
        setValues(stored);
      } else router.push(addedReferrerPath(document.id));
    },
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
  const dirty = FIELDS.some((field) => values[field] !== saved[field]);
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

  return (
    <form
      className={styles.referrerForm}
      aria-label={formLabel}
      onSubmit={(event) => {
        event.preventDefault();
        // Added: the referrer's page is opening; a second post would be
        // refused as a taken code.
        if (!edit && saving.state === "saved") return;
        void saving.save(bodyOf(values));
      }}
    >
      {added ? (
        <MessageBand tone="success">{label("added")}</MessageBand>
      ) : null}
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
      {edit && !values.active ? (
        <MessageBand tone="info">{label("offNote")}</MessageBand>
      ) : null}
      {edit && values.sharePercent !== saved.sharePercent ? (
        <MessageBand tone="info">{label("shareNote")}</MessageBand>
      ) : null}
      {edit && saving.state === "saved" && !dirty ? (
        <MessageBand tone="success">{label("saved")}</MessageBand>
      ) : null}
      {saving.formError === null ? null : (
        <MessageBand tone="error">{saving.formError}</MessageBand>
      )}
      <div className={styles.referrerFooter}>
        <LeaveLink className={formStyles.back} href="/admin/referrals">
          {label("back")}
        </LeaveLink>
        <SaveButton
          saving={saving.saving}
          label={label(edit ? "save" : "create")}
        />
      </div>
    </form>
  );
}
