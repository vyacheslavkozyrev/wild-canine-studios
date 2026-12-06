"use client";

import type { PageTextDocument, PageTextId } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ErrorSummary } from "../form/error-summary";
import { FormFooter } from "../form/form-footer";
import { MessageBand } from "../form/message-band";
import { SaveButton } from "../form/save-button";
import { useUnsavedChanges } from "../form/unsaved-changes";
import { useAdminSave } from "../form/use-admin-save";
import styles from "./content.module.css";
import { MarkdownEditor } from "./markdown-editor";

// The page text editor (F-08 AC-031, AC-032, AC-050; screen 12).

export const pageTextUrl = (id: PageTextId) => `/api/admin/content/pages/${id}`;

const LANGUAGES = ["en", "es"] as const;
const FIELDS = ["body.en", "body.es"];

export function PageTextForm({ page }: { page: PageTextDocument }) {
  const t = useTranslations("Admin");
  const [saved, setSaved] = useState(page.body);
  const [values, setValues] = useState(page.body);
  const saving = useAdminSave<PageTextDocument>({
    url: pageTextUrl(page.id),
    fields: FIELDS,
    onSaved: (document) => {
      setSaved(document.body);
      setValues(document.body);
    },
  });
  const dirty = values.en !== saved.en || values.es !== saved.es;
  useUnsavedChanges(dirty);
  const errorOf = (language: string) => saving.fieldErrors[`body.${language}`];
  const label = (language: string) => t(`PageTexts.body.${language}`);

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void saving.save({ body: values });
      }}
    >
      {saving.state === "saved" && !dirty ? (
        <MessageBand tone="success">{t("Form.saved")}</MessageBand>
      ) : null}
      <ErrorSummary
        labels={LANGUAGES.filter((language) => errorOf(language)).map(label)}
      />
      {LANGUAGES.map((language) => (
        <MarkdownEditor
          key={language}
          field={`body.${language}`}
          label={label(language)}
          language={language}
          value={values[language]}
          error={errorOf(language)}
          onChange={(value) => setValues((v) => ({ ...v, [language]: value }))}
        />
      ))}
      {saving.formError === null ? null : (
        <MessageBand tone="error">{saving.formError}</MessageBand>
      )}
      <FormFooter
        backHref="/admin/content/pages"
        backLabel={t("PageTexts.editorBack")}
      >
        <SaveButton saving={saving.saving} />
      </FormFooter>
    </form>
  );
}
