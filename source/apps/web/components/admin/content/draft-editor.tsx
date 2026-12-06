"use client";

import type { LocalizedText, PolicyVersionDocument } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ErrorSummary } from "../form/error-summary";
import { FormFooter } from "../form/form-footer";
import formStyles from "../form/form.module.css";
import { MessageBand } from "../form/message-band";
import { SaveButton } from "../form/save-button";
import { AdminTextInput } from "../form/text-input";
import { useUnsavedChanges } from "../form/unsaved-changes";
import { useAdminSave } from "../form/use-admin-save";
import styles from "./content.module.css";
import { MarkdownEditor } from "./markdown-editor";

// The draft editor (F-08 AC-035, AC-050; screens 16, 20): the titles and
// Markdown bodies in English and Spanish, saved through `editPolicyDraft`
// with the draft's legal review unchanged (it is chosen at publish).

export const policyVersionUrl = (draft: PolicyVersionDocument) =>
  `/api/admin/content/policies/${draft.policyId}/${draft.version}`;

const LANGUAGES = ["en", "es"] as const;
const PARTS = ["title", "body"] as const;
type Texts = { readonly title: LocalizedText; readonly body: LocalizedText };
const FIELDS = PARTS.flatMap((part) => LANGUAGES.map((l) => `${part}.${l}`));

export function DraftEditor(props: {
  readonly draft: PolicyVersionDocument;
  readonly policyName: string;
}) {
  const { draft } = props;
  const t = useTranslations("Admin");
  const initial = { title: draft.title, body: draft.body };
  const [saved, setSaved] = useState<Texts>(initial);
  const [values, setValues] = useState<Texts>(initial);
  const saving = useAdminSave<PolicyVersionDocument>({
    url: policyVersionUrl(draft),
    fields: FIELDS,
    onSaved: ({ title, body }) => {
      setSaved({ title, body });
      setValues({ title, body });
    },
  });
  const dirty = PARTS.some((part) =>
    LANGUAGES.some(
      (language) => values[part][language] !== saved[part][language],
    ),
  );
  useUnsavedChanges(dirty);
  const label = (field: string) => t(`Policies.fields.${field}`);
  const change =
    (part: keyof Texts, language: keyof LocalizedText) => (value: string) =>
      setValues((v) => ({ ...v, [part]: { ...v[part], [language]: value } }));

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void saving.save({ legalReview: draft.legalReview, ...values });
      }}
    >
      {saving.state === "saved" && !dirty ? (
        <MessageBand tone="success">{t("Form.saved")}</MessageBand>
      ) : null}
      <ErrorSummary
        labels={FIELDS.filter((field) => saving.fieldErrors[field]).map(label)}
      />
      {LANGUAGES.map((language) => (
        <section key={language} className={styles.language}>
          <h2 className={styles.sectionTitle}>
            {t(`Policies.languages.${language}`)}
          </h2>
          <AdminTextInput
            field={`title.${language}`}
            label={label(`title.${language}`)}
            value={values.title[language]}
            error={saving.fieldErrors[`title.${language}`]}
            onChange={change("title", language)}
          />
          <MarkdownEditor
            field={`body.${language}`}
            label={label(`body.${language}`)}
            language={language}
            value={values.body[language]}
            error={saving.fieldErrors[`body.${language}`]}
            onChange={change("body", language)}
          />
        </section>
      ))}
      {saving.formError === null ? null : (
        <MessageBand tone="error">{saving.formError}</MessageBand>
      )}
      <FormFooter
        backHref={`/admin/content/policies/${draft.policyId}`}
        backLabel={t("Policies.backTo", { policy: props.policyName })}
        aside={
          // F-08 T022 opens the discard confirmation (screen 17) from here.
          <button type="button" className={formStyles.danger}>
            {t("Policies.discard")}
          </button>
        }
      >
        <SaveButton saving={saving.saving} />
        {/* F-08 T022 saves first, then opens the publish confirmation (screen 18). */}
        <button type="button" className={formStyles.primary}>
          {t("Policies.publish")}
        </button>
      </FormFooter>
    </form>
  );
}
