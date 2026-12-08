"use client";

import {
  buildHolidayDate,
  DEFAULT_SLOT_MINUTES,
  type HolidayDateDocument,
} from "@wcs/core";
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
import { fieldOfPath, useAdminSave } from "../form/use-admin-save";
import { addedHolidayPath } from "./holiday-paths";
import styles from "./holidays.module.css";

// The date form of a holiday date (F-12 AC-010 to AC-012, AC-014, AC-015;
// screens 04, 05 and 09): the date, the delivery date, the start and end time
// and Published; the slot length is text and the number of slots a preview
// `core` computes. Every rule is `core`'s, through the admin route; the form
// shows what it answers and keeps the typed values.

export const HOLIDAYS_URL = "/api/admin/holidays";

const TEXTS = ["date", "deliveryDate", "startTime", "endTime"] as const;
const FIELDS = [...TEXTS, "published"] as const;
type TextField = (typeof TEXTS)[number];
type Values = Readonly<Record<TextField, string>> & {
  readonly published: boolean;
};

/** The add form: empty, Published unticked (AC-010). */
const EMPTY: Values = {
  date: "",
  deliveryDate: "",
  startTime: "",
  endTime: "",
  published: false,
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

const isDirty = (values: Values, saved: Values) =>
  FIELDS.some((field) => values[field] !== saved[field]);

/** The first and last slot the typed times give, built by `core`, or `null`
 * while the times are not valid or hold no slot (AC-010). */
function previewOf(startTime: string, endTime: string) {
  const day = "2000-01-01";
  const built = buildHolidayDate({
    id: "preview",
    date: day,
    deliveryDate: day,
    startTime: startTime.trim(),
    endTime: endTime.trim(),
    published: false,
  });
  if (!built.ok) return null;
  const first = built.value.slots[0];
  const last = built.value.slots[built.value.slots.length - 1];
  if (first === undefined || last === undefined) return null;
  return {
    count: built.value.slots.length,
    first: first.startTime,
    last: last.startTime,
  };
}

/** The add form at `/admin/holidays/new`; a saved date opens its page. */
export function AddHolidayForm() {
  const router = useRouter();
  const t = useTranslations("Admin");
  const [values, setValues] = useState(EMPTY);
  const saving = useAdminSave<HolidayDateDocument>({
    url: HOLIDAYS_URL,
    method: "POST",
    fields: FIELDS,
    onSaved: (document) => router.push(addedHolidayPath(document.id)),
    refusal: (code, path) => {
      const field = fieldOfPath(path, FIELDS);
      const message = (key: string) => ({
        field: field ?? "date",
        message: t(`Holidays.form.errors.${key}`, {
          minutes: DEFAULT_SLOT_MINUTES,
        }),
      });
      switch (field) {
        case "date":
          return code === "date_taken" ? message("dateTaken") : message("date");
        case "deliveryDate": {
          const before =
            DAY.test(values.date) &&
            DAY.test(values.deliveryDate) &&
            values.deliveryDate < values.date;
          return message(before ? "deliveryBeforeDate" : "deliveryDate");
        }
        case "startTime":
          return message("time");
        case "endTime": {
          if (code === "too_small") return message("rangeTooShort");
          const after =
            TIME.test(values.startTime) &&
            TIME.test(values.endTime) &&
            values.endTime <= values.startTime;
          return message(after ? "endBeforeStart" : "time");
        }
        default:
          return undefined;
      }
    },
  });
  const dirty = isDirty(values, EMPTY);
  useUnsavedChanges(dirty);

  const label = (field: string) => t(`Holidays.form.${field}`);
  const preview = previewOf(values.startTime, values.endTime);
  const publishedId = fieldId("published");

  const text = (field: TextField) => (
    <AdminTextInput
      field={field}
      label={label(field)}
      hint={t(
        field === "date" || field === "deliveryDate"
          ? "Holidays.form.dateHint"
          : "Holidays.form.timeHint",
      )}
      error={saving.fieldErrors[field]}
      value={values[field]}
      onChange={(value) => setValues((v) => ({ ...v, [field]: value }))}
    />
  );

  return (
    <>
      <nav aria-label={t("Holidays.breadcrumb")} className={styles.breadcrumb}>
        <LeaveLink href="/admin/holidays">{t("Sections.holidays")}</LeaveLink>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{t("Holidays.new")}</span>
      </nav>
      <h1 className={styles.title}>{t("Holidays.addTitle")}</h1>
      <form
        className={styles.dateForm}
        aria-label={t("Holidays.addTitle")}
        onSubmit={(event) => {
          event.preventDefault();
          // Added: the date's page is opening; a second post would be
          // refused as a taken day.
          if (saving.state === "saved") return;
          void saving.save(values);
        }}
      >
        <ErrorSummary
          labels={FIELDS.filter(
            (field) => saving.fieldErrors[field] !== undefined,
          ).map(label)}
        />
        <div className={styles.pair}>
          {text("date")}
          {text("deliveryDate")}
        </div>
        <div className={styles.pair}>
          {text("startTime")}
          {text("endTime")}
        </div>
        <div className={styles.slotLength}>
          <p className={styles.slotLengthLabel}>{label("slotLength")}</p>
          <p className={styles.slotLengthValue}>
            {t("Holidays.form.slotLengthValue", {
              minutes: DEFAULT_SLOT_MINUTES,
            })}
          </p>
          <p className={formStyles.note}>{label("slotLengthNote")}</p>
          {preview === null ? null : (
            <p className={styles.preview}>
              {t("Holidays.form.preview", preview)}
            </p>
          )}
        </div>
        <label className={styles.publishedChoice} htmlFor={publishedId}>
          <input
            id={publishedId}
            type="checkbox"
            checked={values.published}
            onChange={(event) =>
              setValues((v) => ({ ...v, published: event.target.checked }))
            }
          />
          {label("published")}
        </label>
        {saving.formError === null ? null : (
          <MessageBand tone="error">{saving.formError}</MessageBand>
        )}
        <div className={styles.dateFooter}>
          <LeaveLink className={formStyles.back} href="/admin/holidays">
            {label("back")}
          </LeaveLink>
          <SaveButton saving={saving.saving} label={label("create")} />
        </div>
      </form>
    </>
  );
}
