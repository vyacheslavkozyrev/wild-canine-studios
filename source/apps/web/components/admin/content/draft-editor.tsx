"use client";

import type { LocalizedText, PolicyVersionDocument } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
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
import { ConfirmDialog } from "./confirm-dialog";
import { MarkdownEditor } from "./markdown-editor";
import { PublishDialog } from "./publish-dialog";

// The draft editor (F-08 AC-035, AC-050; screens 16, 20): the titles and
// Markdown bodies in English and Spanish, saved through `editPolicyDraft`
// with the draft's legal review unchanged (it is chosen at publish).
// "Discard draft" and "Publish…" ask first (AC-036, AC-037; screens 17, 18);
// "Publish…" saves unsaved edits before asking, and a refused or failed save
// opens no confirmation.

export const policyVersionUrl = (draft: PolicyVersionDocument) =>
  `/api/admin/content/policies/${draft.policyId}/${draft.version}`;

const LANGUAGES = ["en", "es"] as const;
const PARTS = ["title", "body"] as const;
type Texts = { readonly title: LocalizedText; readonly body: LocalizedText };
const FIELDS = PARTS.flatMap((part) => LANGUAGES.map((l) => `${part}.${l}`));

export function DraftEditor(props: {
  readonly draft: PolicyVersionDocument;
  readonly policyName: string;
  /** The published version a publish retires, if there is one. */
  readonly published: string | null;
}) {
  const { draft } = props;
  const t = useTranslations("Admin");
  const router = useRouter();
  const [asking, setAsking] = useState<"discard" | "publish" | null>(null);
  const versionsPage = `/admin/content/policies/${draft.policyId}`;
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

  const saveDraft = () =>
    saving.save({ legalReview: draft.legalReview, ...values });
  async function askToPublish() {
    if (saving.saving) return;
    if (dirty && (await saveDraft()) === null) return;
    setAsking("publish");
  }

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void saveDraft();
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
        backHref={versionsPage}
        backLabel={t("Policies.backTo", { policy: props.policyName })}
        aside={
          <button
            type="button"
            className={formStyles.danger}
            onClick={() => setAsking("discard")}
          >
            {t("Policies.discard")}
          </button>
        }
      >
        <SaveButton saving={saving.saving} />
        <button
          type="button"
          className={formStyles.primary}
          onClick={() => void askToPublish()}
        >
          {t("Policies.publish")}
        </button>
      </FormFooter>
      {asking === "discard" ? (
        <DiscardDialog
          url={policyVersionUrl(draft)}
          version={draft.version}
          onCancel={() => setAsking(null)}
          onDiscarded={() => router.push(versionsPage)}
        />
      ) : null}
      {asking === "publish" ? (
        <PublishDialog
          url={policyVersionUrl(draft)}
          version={draft.version}
          policyName={props.policyName}
          published={props.published}
          onCancel={() => setAsking(null)}
          onPublished={() => {
            setAsking(null);
            router.refresh();
          }}
        />
      ) : null}
    </form>
  );
}

/** "Discard draft v0.2?" (screen 17): deletes the draft through
 * `discardPolicyDraft`'s route; a refusal stays in the dialog. */
function DiscardDialog(props: {
  readonly url: string;
  readonly version: string;
  readonly onCancel: () => void;
  readonly onDiscarded: () => void;
}) {
  const t = useTranslations("Admin.Policies");
  const discarding = useAdminSave({
    url: props.url,
    method: "DELETE",
    fields: [],
    onSaved: props.onDiscarded,
  });
  return (
    <ConfirmDialog
      title={t("discardTitle", { version: props.version })}
      text={t("discardText")}
      cancelLabel={t("keepEditing")}
      confirmLabel={t("discardConfirm")}
      tone="danger"
      error={discarding.formError}
      onCancel={props.onCancel}
      onConfirm={() => {
        if (!discarding.saving) void discarding.save(undefined);
      }}
    />
  );
}
