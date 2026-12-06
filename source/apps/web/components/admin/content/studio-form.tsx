"use client";

import type { StudioSettingsDocument } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ErrorSummary } from "../form/error-summary";
import { FormFooter } from "../form/form-footer";
import { MessageBand } from "../form/message-band";
import { SaveButton } from "../form/save-button";
import { AdminTextInput } from "../form/text-input";
import { useUnsavedChanges } from "../form/unsaved-changes";
import { useAdminSave } from "../form/use-admin-save";
import styles from "./content.module.css";

// The studio settings form (F-08 AC-026 to AC-029, AC-050; screens 08–10).
// Every rule is `core`'s, through the admin route; the form shows what it
// answers and keeps the typed values.

export const STUDIO_URL = "/api/admin/content/studio";

/** The form's fields in screen order, by their path in the document. */
const FIELDS = [
  { field: "name" },
  { field: "ownerFirstName" },
  { field: "email" },
  { field: "phone", optional: true },
  { field: "siteUrl", hint: true },
  { field: "instagramHandle", optional: true, hint: true },
  { field: "serviceArea.baseCity" },
  { field: "serviceArea.baseState" },
  { field: "serviceArea.radiusMiles", hint: true },
  { field: "serviceArea.statement.en" },
  { field: "serviceArea.statement.es" },
] as const;

type Field = (typeof FIELDS)[number]["field"];
type Values = Readonly<Record<Field, string>>;
type Tree = Record<string, unknown>;
const FIELD_KEYS: readonly Field[] = FIELDS.map((entry) => entry.field);
/** The label's key: the path without `serviceArea.` (`statement.en`). */
const labelKey = (field: Field) =>
  `Studio.${field.replace("serviceArea.", "")}`;

function valuesOf(settings: StudioSettingsDocument): Values {
  const valueAt = (field: Field) =>
    field.split(".").reduce<unknown>((o, key) => (o as Tree)[key], settings);
  return Object.fromEntries(
    FIELD_KEYS.map((field) => [field, String(valueAt(field))]),
  ) as Values;
}

/** The values as the route takes them; a radius that is not digits is sent
 * as typed, for `core` to refuse. */
function inputOf(values: Values): Tree {
  const input: Tree = {};
  for (const field of FIELD_KEYS) {
    const keys = field.split(".");
    const last = keys.pop() ?? field;
    let into = input;
    for (const key of keys) into = (into[key] ??= {}) as Tree;
    const value = values[field].trim();
    into[last] =
      field === "serviceArea.radiusMiles" && /^\d+$/.test(value)
        ? Number(value)
        : values[field];
  }
  return input;
}

export function StudioForm({ settings }: { settings: StudioSettingsDocument }) {
  const t = useTranslations("Admin");
  const [saved, setSaved] = useState(() => valuesOf(settings));
  const [values, setValues] = useState(saved);
  const saving = useAdminSave<StudioSettingsDocument>({
    url: STUDIO_URL,
    fields: FIELD_KEYS,
    onSaved: (document) => {
      const stored = valuesOf(document);
      setSaved(stored);
      setValues(stored);
    },
  });
  const dirty = FIELD_KEYS.some((field) => values[field] !== saved[field]);
  useUnsavedChanges(dirty);

  const input = (entry: (typeof FIELDS)[number]) => (
    <AdminTextInput
      key={entry.field}
      field={entry.field}
      label={t(labelKey(entry.field))}
      hint={"hint" in entry ? t(`${labelKey(entry.field)}Hint`) : undefined}
      optional={"optional" in entry}
      error={saving.fieldErrors[entry.field]}
      value={values[entry.field]}
      onChange={(value) => setValues((v) => ({ ...v, [entry.field]: value }))}
    />
  );

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void saving.save(inputOf(values));
      }}
    >
      {saving.state === "saved" && !dirty ? (
        <MessageBand tone="success">{t("Form.saved")}</MessageBand>
      ) : null}
      <ErrorSummary
        labels={FIELDS.filter(
          (entry) => saving.fieldErrors[entry.field] !== undefined,
        ).map((entry) => t(labelKey(entry.field)))}
      />
      <div className={styles.columns}>{FIELDS.slice(0, 6).map(input)}</div>
      <h2 className={styles.sectionTitle}>{t("Studio.serviceArea")}</h2>
      <div className={styles.thirds}>{FIELDS.slice(6, 9).map(input)}</div>
      {FIELDS.slice(9).map(input)}
      {saving.formError === null ? null : (
        <MessageBand tone="error">{saving.formError}</MessageBand>
      )}
      <FormFooter backHref="/admin/content" backLabel={t("Studio.back")}>
        <SaveButton saving={saving.saving} />
      </FormFooter>
    </form>
  );
}
