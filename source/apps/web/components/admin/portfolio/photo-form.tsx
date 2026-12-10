"use client";

import type {
  PortfolioFilterItem,
  PortfolioPhotoDocument,
  PortfolioPhotoFilter,
} from "@wcs/core";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { ErrorSummary } from "../form/error-summary";
import { AdminField, fieldId } from "../form/field";
import formStyles from "../form/form.module.css";
import { MessageBand } from "../form/message-band";
import { AdminTextInput } from "../form/text-input";
import { LeaveLink, useUnsavedChanges } from "../form/unsaved-changes";
import { fieldOfPath, useAdminSave } from "../form/use-admin-save";
import { DeletePhoto } from "./delete-photo";
import { addedPhotoPath } from "./portfolio-paths";
import styles from "./portfolio.module.css";

// A photo's form (F-10 AC-021 to AC-024, AC-038; screens 11 to 14 and 19):
// the file, the descriptions and captions in both languages, the filters and
// the two flags. Empty, it adds a photo at `/admin/portfolio/new` and posts
// the file with the fields (multipart); with a stored photo it saves the same
// five fields as JSON and has no file field (T019). Every rule is `core`'s,
// through the admin route; the form shows what it answers and keeps the typed
// values.

export const PORTFOLIO_URL = "/api/admin/portfolio";

const TEXTS = [
  "description.en",
  "description.es",
  "caption.en",
  "caption.es",
] as const;
type TextField = (typeof TEXTS)[number];
const FIELDS = ["file", ...TEXTS, "filters", "published", "bestPhoto"] as const;

/** The label's key of each field, under `Portfolio.form`. */
const LABELS: Readonly<Record<(typeof FIELDS)[number], string>> = {
  file: "file",
  "description.en": "descriptionEn",
  "description.es": "descriptionEs",
  "caption.en": "captionEn",
  "caption.es": "captionEs",
  filters: "filters",
  published: "published",
  bestPhoto: "bestPhoto",
};

type Field = (typeof FIELDS)[number];

/** The message of a field left empty, by its key under `Portfolio.form.missing`. */
const missingKey = (field: string) => LABELS[field as Field];

interface Values {
  readonly texts: Readonly<Record<TextField, string>>;
  readonly filters: readonly PortfolioPhotoFilter[];
  readonly published: boolean;
  readonly bestPhoto: boolean;
}

/** The add form: empty, nothing ticked (D6). */
const EMPTY: Values = {
  texts: {
    "description.en": "",
    "description.es": "",
    "caption.en": "",
    "caption.es": "",
  },
  filters: [],
  published: false,
  bestPhoto: false,
};

const valuesOf = (photo: PortfolioPhotoDocument): Values => ({
  texts: {
    "description.en": photo.description.en,
    "description.es": photo.description.es,
    "caption.en": photo.caption.en,
    "caption.es": photo.caption.es,
  },
  filters: photo.filters,
  published: photo.published,
  bestPhoto: photo.bestPhoto,
});

/** The five fields as the route takes them. */
const inputOf = (values: Values) => ({
  description: {
    en: values.texts["description.en"],
    es: values.texts["description.es"],
  },
  caption: { en: values.texts["caption.en"], es: values.texts["caption.es"] },
  filters: values.filters,
  published: values.published,
  bestPhoto: values.bestPhoto,
});

const sameFilters = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((filter) => b.includes(filter));

const isDirty = (values: Values, saved: Values, file: File | null) =>
  file !== null ||
  TEXTS.some((field) => values.texts[field] !== saved.texts[field]) ||
  !sameFilters(values.filters, saved.filters) ||
  values.published !== saved.published ||
  values.bestPhoto !== saved.bestPhoto;

export function PhotoForm({
  photo,
  onSaved,
  added = false,
  details,
  filters,
}: {
  /** The stored photo to edit; none adds a photo. */
  photo?: PortfolioPhotoDocument;
  /** Called with the saved photo; the add form opens its page. */
  onSaved?: (photo: PortfolioPhotoDocument) => void;
  /** The photo's page was opened right after adding it (`?added=1`). */
  added?: boolean;
  /** What the edit page shows above the fields: preview, source, size. */
  details?: ReactNode;
  /** The stored filter list, in its order: one checkbox for each (F-31 AC-012). */
  filters: readonly PortfolioFilterItem[];
}) {
  const t = useTranslations("Admin");
  const router = useRouter();
  const adding = photo === undefined;
  const [saved, setSaved] = useState(() =>
    photo === undefined ? EMPTY : valuesOf(photo),
  );
  const [values, setValues] = useState(saved);
  const [file, setFile] = useState<File | null>(null);
  // Refusals found before anything is sent (screen 12 shows several at once).
  const [missing, setMissing] = useState<{
    readonly fields: readonly string[];
  }>({ fields: [] });
  const saving = useAdminSave<PortfolioPhotoDocument>({
    url: adding
      ? PORTFOLIO_URL
      : `${PORTFOLIO_URL}/${encodeURIComponent(photo.id)}`,
    method: adding ? "POST" : "PUT",
    fields: FIELDS,
    onSaved: (document) => {
      const kept = valuesOf(document);
      setSaved(kept);
      setValues(kept);
      setFile(null);
      if (adding) router.push(addedPhotoPath(document.id));
      onSaved?.(document);
    },
    refusal: (code, path) => {
      const field = fieldOfPath(path, FIELDS);
      // The body past the limit has no field: it is the file that is too big.
      if (field === "file" || (field === undefined && code === "too_large")) {
        const key = t.has(`Portfolio.form.fileRefused.${code}`)
          ? code
          : "invalid_image";
        return {
          field: "file",
          message: t(`Portfolio.form.fileRefused.${key}`),
        };
      }
      if (
        field === "filters" &&
        (code === "required" || code === "filters_unknown")
      ) {
        return { field, message: t("Portfolio.form.missing.filters") };
      }
      if (
        (field === "description.en" || field === "description.es") &&
        (code === "invalid_text" || code === "required")
      ) {
        return {
          field,
          message: t(`Portfolio.form.missing.${missingKey(field)}`),
        };
      }
      return undefined;
    },
  });
  const dirty = isDirty(values, saved, file);
  useUnsavedChanges(dirty && !(adding && saving.state === "saved"));

  // The first field the check found wrong takes focus (AC-023).
  useEffect(() => {
    const first = missing.fields[0];
    if (first !== undefined) document.getElementById(fieldId(first))?.focus();
  }, [missing]);

  const messages: Readonly<Record<string, string | undefined>> = {
    ...Object.fromEntries(
      missing.fields.map((field) => [
        field,
        t(`Portfolio.form.missing.${missingKey(field)}`),
      ]),
    ),
    ...saving.fieldErrors,
  };
  const label = (field: string) => t(`Portfolio.form.${missingKey(field)}`);

  function submit() {
    const wrong = [
      ...(adding && file === null ? ["file"] : []),
      ...(["description.en", "description.es"] as const).filter(
        (field) => values.texts[field].trim() === "",
      ),
      ...(values.filters.length === 0 ? ["filters"] : []),
    ];
    setMissing({ fields: wrong });
    if (wrong.length > 0) return;
    if (!adding) {
      void saving.save(inputOf(values));
      return;
    }
    // Added: the photo's page is opening; a second post would add it again.
    if (saving.state === "saved") return;
    const body = new FormData();
    if (file !== null) body.append("file", file);
    body.append("fields", JSON.stringify(inputOf(values)));
    void saving.save(body);
  }

  const setText = (field: TextField) => (value: string) =>
    setValues((v) => ({ ...v, texts: { ...v.texts, [field]: value } }));

  const description = (
    field: "description.en" | "description.es",
    note?: string,
  ) => (
    <AdminField
      field={field}
      label={label(field)}
      error={messages[field]}
      {...(note === undefined ? {} : { note })}
    >
      {(control) => (
        <textarea
          {...control}
          className={`${control.className} ${styles.descriptionInput}`}
          rows={2}
          value={values.texts[field]}
          onChange={(event) => setText(field)(event.target.value)}
        />
      )}
    </AdminField>
  );

  const caption = (field: "caption.en" | "caption.es", note?: string) => (
    <AdminTextInput
      field={field}
      label={label(field)}
      optional
      error={messages[field]}
      value={values.texts[field]}
      onChange={setText(field)}
      {...(note === undefined ? {} : { note })}
    />
  );

  const filtersId = fieldId("filters");
  const filtersError = messages.filters;
  const flag = (field: "published" | "bestPhoto") => {
    const id = fieldId(field);
    return (
      <label className={styles.flag} htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          checked={values[field]}
          onChange={(event) =>
            setValues((v) => ({ ...v, [field]: event.target.checked }))
          }
        />
        {t(`Portfolio.form.${field}`)}
      </label>
    );
  };

  const name = adding ? t("Portfolio.add") : (photo?.description.en ?? "");
  const title = adding ? name : t("Portfolio.edit");
  // The band of the last thing done: a save, else the add that opened the page.
  const band =
    saving.state === "saved" && !adding
      ? t("Form.saved")
      : added && !adding && saving.state === "idle"
        ? t(
            photo?.published === true
              ? "Portfolio.addedPublished"
              : "Portfolio.addedUnpublished",
          )
        : null;
  return (
    <>
      <nav aria-label={t("Portfolio.breadcrumb")} className={styles.breadcrumb}>
        <LeaveLink href="/admin/portfolio">{t("Sections.portfolio")}</LeaveLink>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{name}</span>
      </nav>
      <h1 className={styles.title}>{title}</h1>
      <form
        className={styles.photoForm}
        aria-label={name}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {band === null ? null : (
          <MessageBand tone="success">{band}</MessageBand>
        )}
        {details}
        <ErrorSummary
          labels={FIELDS.filter((field) => messages[field] !== undefined).map(
            label,
          )}
        />
        {adding ? (
          <AdminField
            field="file"
            label={label("file")}
            hint={t("Portfolio.form.fileRules")}
            note={t("Portfolio.form.fileNote")}
            error={messages.file}
          >
            {(control) => (
              <div
                className={`${styles.fileBox} ${
                  messages.file === undefined ? "" : styles.fileBoxRefused
                }`}
              >
                <input
                  id={control.id}
                  aria-invalid={control["aria-invalid"]}
                  aria-describedby={control["aria-describedby"]}
                  className={styles.fileNative}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                />
                <span className={styles.fileButton} aria-hidden="true">
                  {t("Portfolio.form.choosePhoto")}
                </span>
                <span className={styles.fileName} aria-hidden="true">
                  {file === null ? t("Portfolio.form.noFile") : file.name}
                </span>
              </div>
            )}
          </AdminField>
        ) : null}
        <div className={styles.pair}>
          {description("description.en")}
          {description("description.es", t("Portfolio.form.descriptionNote"))}
        </div>
        <div className={styles.pair}>
          {caption("caption.en")}
          {caption("caption.es", t("Portfolio.form.captionNote"))}
        </div>
        <fieldset
          className={styles.filterChoice}
          aria-invalid={filtersError !== undefined || undefined}
          aria-describedby={
            filtersError === undefined ? undefined : `${filtersId}-error`
          }
        >
          <legend className={styles.filterLegend}>
            {t("Portfolio.form.filters")}
            <span className={formStyles.hint}>
              {" "}
              {t("Portfolio.form.filtersHint")}
            </span>
          </legend>
          <div className={styles.filterOptions}>
            {filters.map(({ key, name }, index) => (
              <label key={key} className={styles.flag}>
                <input
                  id={index === 0 ? filtersId : undefined}
                  type="checkbox"
                  checked={values.filters.includes(key)}
                  onChange={(event) =>
                    setValues((v) => ({
                      ...v,
                      filters: event.target.checked
                        ? [...v.filters, key]
                        : v.filters.filter((chosen) => chosen !== key),
                    }))
                  }
                />
                {name.en}
              </label>
            ))}
          </div>
          {filtersError === undefined ? null : (
            <p id={`${filtersId}-error`} className={formStyles.fieldError}>
              <span className={formStyles.icon} aria-hidden="true" />
              {filtersError}
            </p>
          )}
        </fieldset>
        <div className={styles.flags}>
          {flag("published")}
          {flag("bestPhoto")}
          {values.bestPhoto && !values.published ? (
            <p className={styles.bestNote}>{t("Portfolio.form.bestNote")}</p>
          ) : null}
        </div>
        {saving.formError === null ? null : (
          <MessageBand tone="error">{saving.formError}</MessageBand>
        )}
        <div className={styles.photoFooter}>
          <LeaveLink className={formStyles.back} href="/admin/portfolio">
            {t("Portfolio.form.back")}
          </LeaveLink>
          {adding ? null : (
            <DeletePhoto
              url={`${PORTFOLIO_URL}/${encodeURIComponent(photo.id)}`}
            />
          )}
          <button
            type="submit"
            className={formStyles.primary}
            disabled={saving.saving}
          >
            {saving.saving
              ? adding
                ? t("Portfolio.form.uploading")
                : t("Form.saving")
              : adding
                ? t("Portfolio.form.create")
                : t("Form.save")}
          </button>
        </div>
      </form>
    </>
  );
}
