"use client";

import { buildHolidayDate, type HolidayDateDocument } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { formatAdminLongDate, formatAdminMonthDay } from "../../../site/format";
import { ErrorSummary } from "../form/error-summary";
import { fieldId } from "../form/field";
import formStyles from "../form/form.module.css";
import { MessageBand } from "../form/message-band";
import { SaveButton } from "../form/save-button";
import { AdminTextInput } from "../form/text-input";
import { LeaveLink, useUnsavedChanges } from "../form/unsaved-changes";
import { fieldOfPath, useAdminSave } from "../form/use-admin-save";
import { DeleteDate } from "./delete-date";
import { addedHolidayPath } from "./holiday-paths";
import styles from "./holidays.module.css";
import { SlotList } from "./slot-list";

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

const valuesOf = (date: HolidayDateDocument): Values => ({
  date: date.date,
  deliveryDate: date.deliveryDate,
  startTime: date.slots[0]?.startTime ?? "",
  endTime: date.slots[date.slots.length - 1]?.endTime ?? "",
  published: date.published,
});

/** The body of a save: until the form edits several windows (F-12 T020), the
 * two time fields are one window, and a date whose times were not touched
 * keeps the windows it has. */
const bodyOf = (
  values: Values,
  saved: Values,
  stored: HolidayDateDocument | null,
) => ({
  date: values.date,
  deliveryDate: values.deliveryDate,
  published: values.published,
  windows:
    stored !== null &&
    values.startTime === saved.startTime &&
    values.endTime === saved.endTime
      ? stored.slots.map(({ startTime, endTime }) => ({ startTime, endTime }))
      : [{ startTime: values.startTime, endTime: values.endTime }],
});

/** The form field a refused path names; a window's field is the time field. */
function fieldOfRefusal(path: unknown): string | undefined {
  if (Array.isArray(path) && path[0] === "windows") {
    return fieldOfPath([path[2] ?? "startTime"], FIELDS);
  }
  return fieldOfPath(path, FIELDS);
}

const isHeldOrBooked = (date: HolidayDateDocument) =>
  date.slots.some((slot) => slot.status === "held" || slot.status === "booked");

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

const isDirty = (values: Values, saved: Values) =>
  FIELDS.some((field) => values[field] !== saved[field]);

const timeToMinutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** The first and last slot the typed times give, built by `core`, or `null`
 * while the times are not valid or hold no slot (AC-010). */
function previewOf(startTime: string, endTime: string) {
  const day = "2000-01-01";
  const built = buildHolidayDate({
    id: "preview",
    date: day,
    deliveryDate: day,
    windows: [{ startTime: startTime.trim(), endTime: endTime.trim() }],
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
    minutes: timeToMinutes(last.endTime) - timeToMinutes(first.startTime),
  };
}

type Mode =
  | { readonly kind: "add" }
  | {
      readonly kind: "edit";
      readonly date: HolidayDateDocument;
      readonly added: boolean;
    };

/** The add form at `/admin/holidays/new`; a saved date opens its page. */
export function AddHolidayForm() {
  return <HolidayEditor mode={{ kind: "add" }} />;
}

/** A stored date's form and slots at `/admin/holidays/<id>`; `added` right
 * after it was added (AC-011). */
export function HolidayDateForm({
  date,
  added = false,
}: {
  date: HolidayDateDocument;
  added?: boolean;
}) {
  useEffect(() => {
    // The message is shown once: a reload of the page does not repeat it.
    if (added) window.history.replaceState(null, "", window.location.pathname);
  }, [added]);
  return <HolidayEditor mode={{ kind: "edit", date, added }} />;
}

function HolidayEditor({ mode }: { mode: Mode }) {
  const router = useRouter();
  const t = useTranslations("Admin");
  const edit = mode.kind === "edit";
  const [stored, setStored] = useState<HolidayDateDocument | null>(
    mode.kind === "edit" ? mode.date : null,
  );
  const [saved, setSaved] = useState<Values>(
    mode.kind === "edit" ? valuesOf(mode.date) : EMPTY,
  );
  const [values, setValues] = useState(saved);
  const [slotMessage, setSlotMessage] = useState<"closed" | "reopened" | null>(
    null,
  );
  const locked = stored !== null && isHeldOrBooked(stored);
  const saving = useAdminSave<HolidayDateDocument>({
    url: stored === null ? HOLIDAYS_URL : `${HOLIDAYS_URL}/${stored.id}`,
    method: stored === null ? "POST" : "PUT",
    fields: FIELDS,
    onSaved: (document) => {
      if (stored === null) {
        router.push(addedHolidayPath(document.id));
        return;
      }
      const kept = valuesOf(document);
      setStored(document);
      setSlotMessage(null);
      setSaved(kept);
      setValues(kept);
    },
    refusal: (code, path) => {
      const field = fieldOfRefusal(path);
      const message = (key: string) => ({
        field: field ?? "date",
        message: t(`Holidays.form.errors.${key}`),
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
          const after =
            TIME.test(values.startTime) &&
            TIME.test(values.endTime) &&
            values.endTime <= values.startTime;
          return message(after ? "endBeforeStart" : "time");
        }
        case "published":
          return code === "has_held_or_booked_slots"
            ? message("unpublishLocked")
            : undefined;
        default:
          return undefined;
      }
    },
  });
  const dirty = isDirty(values, saved);
  useUnsavedChanges(dirty);

  const title =
    stored === null ? t("Holidays.addTitle") : formatAdminLongDate(stored.date);
  const label = (field: string) => t(`Holidays.form.${field}`);
  const preview = previewOf(values.startTime, values.endTime);
  const publishedId = fieldId("published");

  const timesChanged =
    values.startTime !== saved.startTime || values.endTime !== saved.endTime;

  const text = (field: TextField) =>
    locked && field !== "deliveryDate" ? (
      <div className={styles.readOnly}>
        <p className={styles.readOnlyLabel}>{label(field)}</p>
        <p className={styles.readOnlyValue}>{saved[field]}</p>
      </div>
    ) : (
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
        <span aria-current="page">
          {mode.kind === "edit"
            ? formatAdminMonthDay(mode.date.date)
            : t("Holidays.new")}
        </span>
      </nav>
      <h1 className={styles.title}>{title}</h1>
      <form
        className={styles.dateForm}
        aria-label={title}
        onSubmit={(event) => {
          event.preventDefault();
          // Added: the date's page is opening; a second post would be
          // refused as a taken day.
          if (!edit && saving.state === "saved") return;
          void saving.save(bodyOf(values, saved, stored));
        }}
      >
        {slotMessage === null ? null : (
          <MessageBand tone="success">
            {t(`Holidays.slots.${slotMessage}`)}
          </MessageBand>
        )}
        {edit && saving.state === "saved" && !dirty ? (
          <MessageBand tone="success">{t("Holidays.form.saved")}</MessageBand>
        ) : null}
        {mode.kind === "edit" &&
        mode.added &&
        saving.state === "idle" &&
        slotMessage === null &&
        !dirty ? (
          <MessageBand tone="success">{t("Holidays.form.added")}</MessageBand>
        ) : null}
        {saving.fieldErrors.published === undefined ? null : (
          <MessageBand tone="error">{saving.fieldErrors.published}</MessageBand>
        )}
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
          {preview === null ? null : (
            <p className={styles.slotLengthValue}>
              {t("Holidays.form.slotLengthValue", { minutes: preview.minutes })}
            </p>
          )}
          {locked ? (
            <p className={formStyles.note}>{label("lockedNote")}</p>
          ) : null}
          {preview === null ? null : (
            <p className={styles.preview}>
              {t("Holidays.form.preview", {
                count: preview.count,
                first: preview.first,
                last: preview.last,
              })}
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
        {!locked && timesChanged ? (
          <MessageBand tone="info">{label("timesWarning")}</MessageBand>
        ) : null}
        {saving.formError === null ? null : (
          <MessageBand tone="error">{saving.formError}</MessageBand>
        )}
        <div className={styles.dateFooter}>
          <LeaveLink className={formStyles.back} href="/admin/holidays">
            {label("back")}
          </LeaveLink>
          <SaveButton
            saving={saving.saving}
            {...(edit ? {} : { label: label("create") })}
          />
        </div>
      </form>
      {stored === null ? null : (
        <>
          <SlotList
            date={stored}
            slotsUrl={`${HOLIDAYS_URL}/${stored.id}/slots`}
            onChanged={(document, message) => {
              setStored(document);
              setSlotMessage(message);
            }}
          />
          <DeleteDate
            date={stored}
            locked={locked}
            url={`${HOLIDAYS_URL}/${stored.id}`}
          />
        </>
      )}
    </>
  );
}
