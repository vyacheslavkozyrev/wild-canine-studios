"use client";

import type { EmailMessageDefinition, EmailTemplateDocument } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AdminField } from "../form/field";
import { FormFooter } from "../form/form-footer";
import { MessageBand } from "../form/message-band";
import { SaveButton } from "../form/save-button";
import { useUnsavedChanges } from "../form/unsaved-changes";
import { useAdminSave } from "../form/use-admin-save";
import { emailProblems } from "./email-messages";
import styles from "./emails.module.css";
import { PlaceholderCard } from "./placeholder-card";

// The editor of one email (F-09 AC-027, AC-028; screens 03, 04, 07 and 09):
// the subject and the Markdown text per language, English at the left and
// Spanish at the right from 1024 px, stacked below; a studio message has
// English only. Every rule is `core`'s, through the admin route; the form
// shows what it answers and keeps the typed text. Preview and the test send
// join the footer in T017.

export const emailUrl = (key: string) => `/api/admin/emails/${key}`;

type Language = "en" | "es";
interface Values {
  readonly subject: Record<Language, string>;
  readonly body: Record<Language, string>;
}

const valuesOf = (template: EmailTemplateDocument): Values => ({
  subject: { en: template.subject.en, es: template.subject.es ?? "" },
  body: { en: template.body.en, es: template.body.es ?? "" },
});

export function EmailEditor({
  message,
  template,
}: {
  message: EmailMessageDefinition;
  template: EmailTemplateDocument;
}) {
  const t = useTranslations("Admin");
  const languages: readonly Language[] =
    message.recipient === "client" ? ["en", "es"] : ["en"];
  const fields = languages.flatMap((language) => [
    `subject.${language}`,
    `body.${language}`,
  ]);
  const [saved, setSaved] = useState(() => valuesOf(template));
  const [values, setValues] = useState(saved);
  const saving = useAdminSave<EmailTemplateDocument>({
    url: emailUrl(message.key),
    fields,
    refusals: (answer) => emailProblems(t, answer),
    onSaved: (document) => {
      const next = valuesOf(document);
      setSaved(next);
      setValues(next);
    },
  });
  const dirty = languages.some(
    (language) =>
      values.subject[language] !== saved.subject[language] ||
      values.body[language] !== saved.body[language],
  );
  useUnsavedChanges(dirty);

  const body = (section: "subject" | "body") =>
    Object.fromEntries(languages.map((l) => [l, values[section][l]]));
  const set = (section: "subject" | "body", language: Language, v: string) =>
    setValues((current) => ({
      ...current,
      [section]: { ...current[section], [language]: v },
    }));

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void saving.save({
          key: message.key,
          subject: body("subject"),
          body: body("body"),
        });
      }}
    >
      {saving.state === "saved" && !dirty ? (
        <MessageBand tone="success">{t("Emails.editor.saved")}</MessageBand>
      ) : null}
      {saving.problems.length === 0 ? null : (
        <div className={styles.summary} role="alert">
          <MessageBand tone="error">
            {t("Emails.editor.summary", { count: saving.problems.length })}
          </MessageBand>
          <ul>
            {saving.problems.map(({ field, message: text, summary }) => (
              <li key={`${field}-${text}`}>{summary ?? text}</li>
            ))}
          </ul>
        </div>
      )}
      <PlaceholderCard message={message} />
      <div className={styles.languages}>
        {languages.map((language) => (
          <section
            key={language}
            className={styles.language}
            aria-labelledby={`email-language-${language}`}
          >
            <h2
              className={styles.languageTitle}
              id={`email-language-${language}`}
            >
              {t(`Emails.editor.language.${language}`)}
            </h2>
            {message.recipient === "studio" ? (
              <p className={styles.cardLead}>{t("Emails.editor.studioOnly")}</p>
            ) : null}
            <AdminField
              field={`subject.${language}`}
              label={t("Emails.editor.subject")}
              error={saving.fieldErrors[`subject.${language}`]}
            >
              {(control) => (
                <input
                  {...control}
                  lang={language}
                  value={values.subject[language]}
                  onChange={(event) =>
                    set("subject", language, event.target.value)
                  }
                />
              )}
            </AdminField>
            <AdminField
              field={`body.${language}`}
              label={t("Emails.editor.body")}
              hint={t("Emails.editor.markdown")}
              error={saving.fieldErrors[`body.${language}`]}
            >
              {(control) => (
                <textarea
                  {...control}
                  lang={language}
                  rows={10}
                  value={values.body[language]}
                  onChange={(event) =>
                    set("body", language, event.target.value)
                  }
                />
              )}
            </AdminField>
          </section>
        ))}
      </div>
      {saving.formError === null ? null : (
        <MessageBand tone="error">{saving.formError}</MessageBand>
      )}
      <FormFooter
        backHref="/admin/content/emails"
        backLabel={t("Emails.editor.back")}
      >
        <SaveButton saving={saving.saving} />
      </FormFooter>
    </form>
  );
}
