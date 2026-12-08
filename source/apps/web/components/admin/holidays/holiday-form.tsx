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

// The date form of a holiday date (F-12 AC-010 to AC-015; screens 04 to 07 and
// 09): the date, the delivery date, a list of time windows (each one session)
// and Published. A window shows its length as text; the number of sessions is
// a preview `core` computes. A window whose session is held or booked is
// read-only. Every rule is `core`'s, through the admin route; the form shows
// what it answers and keeps the typed values.

export const HOLIDAYS_URL = "/api/admin/holidays";

const TEXTS = ["date", "deliveryDate"] as const;
type TextField = (typeof TEXTS)[number];
type WindowField = "startTime" | "endTime";

interface Row {
  /** A stable React key; the position in the list is the window's number. */
  readonly key: number;
  readonly startTime: string;
  readonly endTime: string;
  /** The window's session is held or booked: read-only, no Remove. */
  readonly locked: boolean;
}

interface Values {
  readonly date: string;
  readonly deliveryDate: string;
  readonly published: boolean;
  readonly rows: readonly Row[];
}

let lastRowKey = 0;
const newRow = (startTime = "", endTime = "", locked = false): Row => ({
  key: ++lastRowKey,
  startTime,
  endTime,
  locked,
});

/** The add form: empty with one empty window, Published unticked (AC-010). */
const empty = (): Values => ({
  date: "",
  deliveryDate: "",
  published: false,
  rows: [newRow()],
});

const valuesOf = (date: HolidayDateDocument): Values => ({
  date: date.date,
  deliveryDate: date.deliveryDate,
  published: date.published,
  rows: date.slots.map((slot) =>
    newRow(
      slot.startTime,
      slot.endTime,
      slot.status === "held" || slot.status === "booked",
    ),
  ),
});

/** The body of a save: the windows as typed, so an unchanged one is sent
 * exactly as stored and keeps its session (D1). */
const bodyOf = (values: Values) => ({
  date: values.date,
  deliveryDate: values.deliveryDate,
  published: values.published,
  windows: values.rows.map(({ startTime, endTime }) => ({
    startTime,
    endTime,
  })),
});

const windowKey = (index: number, field: WindowField) =>
  `windows.${index}.${field}`;
const WINDOW_PATH = /^windows\.(\d+)\.(startTime|endTime)$/;

const isHeldOrBooked = (date: HolidayDateDocument) =>
  date.slots.some((slot) => slot.status === "held" || slot.status === "booked");

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

const windowsOf = (rows: readonly Row[]) =>
  rows.map((row) => `${row.startTime}-${row.endTime}`).join(",");

const windowsChanged = (values: Values, saved: Values) =>
  windowsOf(values.rows) !== windowsOf(saved.rows);

const isDirty = (values: Values, saved: Values) =>
  TEXTS.some((field) => values[field] !== saved[field]) ||
  values.published !== saved.published ||
  windowsChanged(values, saved);

const timeToMinutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** The session `core` builds from one typed window, or `null` while its times
 * are not valid. */
function sessionOf(row: Row) {
  const day = "2000-01-01";
  const built = buildHolidayDate({
    id: "preview",
    date: day,
    deliveryDate: day,
    windows: [{ startTime: row.startTime.trim(), endTime: row.endTime.trim() }],
    published: false,
  });
  return built.ok ? (built.value.slots[0] ?? null) : null;
}

const lengthOf = (row: Row) => {
  const session = sessionOf(row);
  return session === null
    ? null
    : timeToMinutes(session.endTime) - timeToMinutes(session.startTime);
};

/** The sessions the valid windows give, in time order, built by `core`, or
 * `null` while there are none (AC-010). */
function previewOf(rows: readonly Row[]) {
  const day = "2000-01-01";
  const built = buildHolidayDate({
    id: "preview",
    date: day,
    deliveryDate: day,
    windows: rows
      .filter((row) => sessionOf(row) !== null)
      .map((row) => ({
        startTime: row.startTime.trim(),
        endTime: row.endTime.trim(),
      })),
    published: false,
  });
  if (!built.ok || built.value.slots.length === 0) return null;
  return {
    count: built.value.slots.length,
    windows: built.value.slots
      .map((slot) => `${slot.startTime}–${slot.endTime}`)
      .join(", "),
  };
}

/** The window (number from 1) another valid window overlaps, if any. */
function overlapOf(rows: readonly Row[], index: number): number | null {
  const row = rows[index];
  if (row === undefined || sessionOf(row) === null) return null;
  const other = rows.findIndex(
    (candidate, i) =>
      i !== index &&
      sessionOf(candidate) !== null &&
      row.startTime.trim() < candidate.endTime.trim() &&
      candidate.startTime.trim() < row.endTime.trim(),
  );
  return other < 0 ? null : other + 1;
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

const ADD_WINDOW_ID = "holiday-add-window";

function HolidayEditor({ mode }: { mode: Mode }) {
  const router = useRouter();
  const t = useTranslations("Admin");
  const edit = mode.kind === "edit";
  const [stored, setStored] = useState<HolidayDateDocument | null>(
    mode.kind === "edit" ? mode.date : null,
  );
  const [saved, setSaved] = useState<Values>(() =>
    mode.kind === "edit" ? valuesOf(mode.date) : empty(),
  );
  const [values, setValues] = useState(saved);
  const [slotMessage, setSlotMessage] = useState<"closed" | "reopened" | null>(
    null,
  );
  // A new object each time, so the same element can be focused again.
  const [focus, setFocus] = useState<{ id: string } | null>(null);
  useEffect(() => {
    if (focus !== null) document.getElementById(focus.id)?.focus();
  }, [focus]);
  const locked = stored !== null && isHeldOrBooked(stored);
  const windowFields = values.rows.flatMap((_, i) => [
    windowKey(i, "startTime"),
    windowKey(i, "endTime"),
  ]);
  // The form's fields in the order it shows them.
  const fields = [...TEXTS, ...windowFields, "published"];
  const saving = useAdminSave<HolidayDateDocument>({
    url: stored === null ? HOLIDAYS_URL : `${HOLIDAYS_URL}/${stored.id}`,
    method: stored === null ? "POST" : "PUT",
    fields,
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
      const field = fieldOfPath(path, fields);
      const message = (
        key: string,
        messageValues?: Record<string, number>,
      ) => ({
        field: field ?? "date",
        message: t(`Holidays.form.errors.${key}`, messageValues),
      });
      const inWindow = WINDOW_PATH.exec(field ?? "");
      if (inWindow !== null) {
        if (code === "schedule_locked") return undefined;
        const index = Number(inWindow[1]);
        const row = values.rows[index];
        if (inWindow[2] === "startTime") {
          const overlaps = overlapOf(values.rows, index);
          return overlaps === null
            ? message("time")
            : message("overlap", { n: overlaps });
        }
        const after =
          row !== undefined &&
          TIME.test(row.startTime) &&
          TIME.test(row.endTime) &&
          row.endTime <= row.startTime;
        return message(after ? "endBeforeStart" : "time");
      }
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
  const label = (field: string, n?: number) =>
    t(`Holidays.form.${field}`, n === undefined ? undefined : { n });
  const preview = previewOf(values.rows);
  const publishedId = fieldId("published");

  const changeRow = (index: number, change: Partial<Row>) =>
    setValues((v) => ({
      ...v,
      rows: v.rows.map((row, i) => (i === index ? { ...row, ...change } : row)),
    }));

  const text = (field: TextField) =>
    locked && field === "date" ? (
      <div className={styles.readOnly}>
        <p className={styles.readOnlyLabel}>{label(field)}</p>
        <p className={styles.readOnlyValue}>{saved[field]}</p>
      </div>
    ) : (
      <AdminTextInput
        field={field}
        label={label(field)}
        hint={t("Holidays.form.dateHint")}
        error={saving.fieldErrors[field]}
        value={values[field]}
        onChange={(value) => setValues((v) => ({ ...v, [field]: value }))}
      />
    );

  const timeField = (row: Row, index: number, field: WindowField) =>
    row.locked ? (
      <div className={styles.readOnly}>
        <p className={styles.readOnlyLabel}>{label(field)}</p>
        <p className={styles.readOnlyValue}>{row[field]}</p>
      </div>
    ) : (
      <AdminTextInput
        field={windowKey(index, field)}
        label={label(field)}
        hint={t("Holidays.form.timeHint")}
        error={saving.fieldErrors[windowKey(index, field)]}
        value={row[field]}
        onChange={(value) => changeRow(index, { [field]: value })}
      />
    );

  const errorLabels = fields
    .filter((field) => saving.fieldErrors[field] !== undefined)
    .map((field) => {
      const inWindow = WINDOW_PATH.exec(field);
      if (inWindow === null) return label(field);
      return label(
        inWindow[2] === "startTime" ? "windowStart" : "windowEnd",
        Number(inWindow[1]) + 1,
      );
    });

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
          void saving.save(bodyOf(values));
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
        <ErrorSummary labels={errorLabels} />
        <div className={styles.pair}>
          {text("date")}
          {text("deliveryDate")}
        </div>
        {locked ? (
          <p className={formStyles.note}>{label("dateLockedNote")}</p>
        ) : null}
        <div className={styles.windowList}>
          {values.rows.map((row, index) => {
            const minutes = lengthOf(row);
            return (
              <fieldset key={row.key} className={styles.window}>
                <legend className={styles.windowTitle}>
                  {label("window", index + 1)}
                </legend>
                {row.locked ? (
                  <p className={styles.windowLocked}>{label("lockedNote")}</p>
                ) : null}
                <div className={styles.pair}>
                  {timeField(row, index, "startTime")}
                  {timeField(row, index, "endTime")}
                </div>
                <div className={styles.windowFoot}>
                  <p className={styles.windowLength}>
                    {minutes === null
                      ? null
                      : t("Holidays.form.windowLength", { minutes })}
                  </p>
                  {values.rows.length > 1 && !row.locked ? (
                    <button
                      type="button"
                      className={`${formStyles.secondary} ${styles.windowButton}`}
                      aria-label={label("removeLabel", index + 1)}
                      onClick={() => {
                        setValues((v) => ({
                          ...v,
                          rows: v.rows.filter((_, i) => i !== index),
                        }));
                        setFocus({ id: ADD_WINDOW_ID });
                      }}
                    >
                      {label("remove")}
                    </button>
                  ) : null}
                </div>
              </fieldset>
            );
          })}
          <button
            type="button"
            id={ADD_WINDOW_ID}
            className={`${formStyles.secondary} ${styles.addWindow}`}
            onClick={() => {
              setValues((v) => ({ ...v, rows: [...v.rows, newRow()] }));
              setFocus({
                id: fieldId(windowKey(values.rows.length, "startTime")),
              });
            }}
          >
            {label("addWindow")}
          </button>
        </div>
        {preview === null ? null : (
          <p className={styles.preview}>
            {t("Holidays.form.preview", {
              count: preview.count,
              windows: preview.windows,
            })}
          </p>
        )}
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
        {edit && windowsChanged(values, saved) ? (
          <MessageBand tone="info">{label("windowWarning")}</MessageBand>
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
