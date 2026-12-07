"use client";

import type { PricingSettingsDocument, ServiceDocument } from "@wcs/core";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ErrorSummary } from "../form/error-summary";
import { AdminField, fieldId } from "../form/field";
import formStyles from "../form/form.module.css";
import { MessageBand } from "../form/message-band";
import { SaveButton } from "../form/save-button";
import { AdminTextInput } from "../form/text-input";
import { LeaveLink, useUnsavedChanges } from "../form/unsaved-changes";
import { fieldOfPath, useAdminSave } from "../form/use-admin-save";
import { dollarsText, formatDollars } from "../../../site/format";
import styles from "./services.module.css";

// A service's form at `/admin/services/<id>` (F-11 AC-007 to AC-011, AC-025;
// screens 06 to 09): the names and descriptions in both languages, the
// session length, the number of photos, the price in dollars and whether the
// service is offered; the availability is shown, never changed (D2). The
// same form, empty, adds a service at `/admin/services/new` (AC-012 to
// AC-014; screens 10 to 12), where the availability is chosen once. Every
// rule is `core`'s, through the admin route; the form shows what it answers
// and keeps the typed values.

export const SERVICES_URL = "/api/admin/services";

/** The query of a service's page right after it was added (screen 12). */
export const ADDED_QUERY = "added";

/** The page of a service just added, which says so (AC-013). */
export const addedServicePath = (id: string) =>
  `/admin/services/${encodeURIComponent(id)}?${ADDED_QUERY}=1`;

const AVAILABILITIES = ["holiday", "any_date"] as const;
type Availability = ServiceDocument["availability"];

/** The texts of the form in screen order, by their path in the document. */
const TEXTS = [
  "name.en",
  "name.es",
  "description.en",
  "description.es",
] as const;
const NUMBERS = ["sessionMinutes", "photoCount", "priceCents"] as const;
const FIELDS = [...TEXTS, ...NUMBERS, "availability", "active"] as const;

type TextField = (typeof TEXTS)[number];
/** The fields typed as text: the texts, the counts and the price. */
type TypedField = TextField | (typeof NUMBERS)[number];
type Values = Readonly<Record<TypedField, string>> & {
  /** Not chosen yet (`""`) only on the add form (AC-012). */
  readonly availability: Availability | "";
  readonly active: boolean;
};

const isText = (field: string | undefined): field is TextField =>
  TEXTS.some((text) => text === field);

/** The label's key of each field, under `Services.form`. */
const LABELS: Readonly<Record<string, string>> = {
  "name.en": "nameEn",
  "name.es": "nameEs",
  "description.en": "descriptionEn",
  "description.es": "descriptionEs",
  sessionMinutes: "sessionMinutes",
  photoCount: "photoCount",
  priceCents: "price",
  availability: "availability",
  active: "active",
};

function valuesOf(service: ServiceDocument): Values {
  return {
    "name.en": service.name.en,
    "name.es": service.name.es,
    "description.en": service.description.en,
    "description.es": service.description.es,
    sessionMinutes: String(service.sessionMinutes),
    photoCount: String(service.photoCount),
    priceCents: dollarsText(service.priceCents),
    availability: service.availability,
    active: service.active,
  };
}

/** The add form: empty, nothing chosen, offered to clients (AC-012). */
const EMPTY: Values = {
  "name.en": "",
  "name.es": "",
  "description.en": "",
  "description.es": "",
  sessionMinutes: "",
  photoCount: "",
  priceCents: "",
  availability: "",
  active: true,
};

/** A count as the route takes it: digits as a number, anything else as
 * typed, for `core` to refuse. */
function countOf(typed: string): number | string {
  const trimmed = typed.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : typed;
}

/** The values as the route takes them; the price is typed in dollars. An
 * availability not chosen is left out, for `core` to refuse (AC-014). */
function inputOf(values: Values) {
  return {
    name: { en: values["name.en"], es: values["name.es"] },
    description: { en: values["description.en"], es: values["description.es"] },
    sessionMinutes: countOf(values.sessionMinutes),
    photoCount: countOf(values.photoCount),
    price: values.priceCents,
    availability: values.availability === "" ? undefined : values.availability,
    active: values.active,
  };
}

const isDirty = (values: Values, saved: Values) =>
  FIELDS.some((field) => values[field] !== saved[field]);

/** The deposit and the referral discount the price must cover. */
type Settings = { readonly settings: PricingSettingsDocument };

/** A stored service's form; `added` right after it was added (screen 12). */
export function ServiceForm({
  service,
  settings,
  added = false,
}: Settings & { service: ServiceDocument; added?: boolean }) {
  useEffect(() => {
    // The message is shown once: a reload of the page does not repeat it.
    if (added) window.history.replaceState(null, "", window.location.pathname);
  }, [added]);
  return (
    <ServiceEditor
      settings={settings}
      mode={{ kind: "edit", service, added }}
    />
  );
}

/** The add form at `/admin/services/new`; a saved service opens its page. */
export function AddServiceForm({ settings }: Settings) {
  const router = useRouter();
  return (
    <ServiceEditor
      settings={settings}
      mode={{
        kind: "add",
        onAdded: (service) => router.push(addedServicePath(service.id)),
      }}
    />
  );
}

type Mode =
  | {
      readonly kind: "edit";
      readonly service: ServiceDocument;
      readonly added: boolean;
    }
  | {
      readonly kind: "add";
      readonly onAdded: (service: ServiceDocument) => void;
    };

function ServiceEditor({ settings, mode }: Settings & { mode: Mode }) {
  const t = useTranslations("Admin");
  const [saved, setSaved] = useState(() =>
    mode.kind === "edit" ? valuesOf(mode.service) : EMPTY,
  );
  const [values, setValues] = useState(saved);
  const saving = useAdminSave<ServiceDocument>({
    url:
      mode.kind === "edit"
        ? `${SERVICES_URL}/${encodeURIComponent(mode.service.id)}`
        : SERVICES_URL,
    method: mode.kind === "edit" ? "PUT" : "POST",
    fields: FIELDS,
    onSaved: (document) => {
      const kept = valuesOf(document);
      setSaved(kept);
      setValues(kept);
      if (mode.kind === "add") mode.onAdded(document);
    },
    refusal: (code, path) => {
      // The pricing settings are gone (F-07 T012): nothing to fix in a field.
      if (code === "not_found") return "failed";
      if (code === "last_active_service") {
        return { field: "active", message: t("Services.form.lastActive") };
      }
      const field = fieldOfPath(path, FIELDS);
      if (mode.kind === "add" && field === "availability") {
        return { field, message: t("Services.form.availabilityMissing") };
      }
      if (code === "price_below_deposit" && field === "priceCents") {
        return {
          field,
          message: t("Services.form.priceBelowDeposit", {
            percent: settings.referralDiscountPercent,
            deposit: formatDollars(settings.depositCents),
          }),
        };
      }
      if ((code === "invalid_text" || code === "required") && isText(field)) {
        return {
          field,
          message: t(`Services.form.missing.${LABELS[field] ?? field}`),
        };
      }
      return undefined;
    },
  });
  const dirty = isDirty(values, saved);
  const name = mode.kind === "edit" ? saved["name.en"] : t("Services.add");
  useUnsavedChanges(dirty);

  const label = (field: string) => t(`Services.form.${LABELS[field] ?? field}`);
  const change = (field: TypedField) => (value: string) =>
    setValues((v) => ({ ...v, [field]: value }));

  const text = (field: TextField) => (
    <AdminTextInput
      field={field}
      label={label(field)}
      error={saving.fieldErrors[field]}
      value={values[field]}
      onChange={change(field)}
    />
  );

  const description = (field: TextField) => (
    <AdminField
      field={field}
      label={label(field)}
      error={saving.fieldErrors[field]}
    >
      {(control) => (
        <textarea
          {...control}
          className={`${control.className} ${styles.description}`}
          rows={2}
          value={values[field]}
          onChange={(event) => change(field)(event.target.value)}
        />
      )}
    </AdminField>
  );

  const number = (
    field: (typeof NUMBERS)[number],
    hint: string,
    unit?: { prefix?: string; suffix?: string },
  ): ReactNode => (
    <AdminField
      field={field}
      label={label(field)}
      hint={hint}
      error={saving.fieldErrors[field]}
    >
      {(control) => (
        <div className={styles.unitField}>
          {unit?.prefix === undefined ? null : (
            <span className={styles.prefix} aria-hidden="true">
              {unit.prefix}
            </span>
          )}
          <input
            {...control}
            className={[
              control.className,
              unit?.prefix === undefined ? "" : styles.amountInput,
              unit?.suffix === undefined ? "" : styles.minutesInput,
            ]
              .filter((className) => className !== "")
              .join(" ")}
            inputMode={field === "priceCents" ? "decimal" : "numeric"}
            value={values[field]}
            onChange={(event) => change(field)(event.target.value)}
          />
          {unit?.suffix === undefined ? null : (
            <span className={styles.suffix} aria-hidden="true">
              {unit.suffix}
            </span>
          )}
        </div>
      )}
    </AdminField>
  );

  const activeId = fieldId("active");
  const activeError = saving.fieldErrors.active;

  // The choice of the add form (screens 10 and 11): nothing preselected, each
  // option explained, the note below the options and the message below it;
  // the first option takes focus when the choice is missing.
  const availabilityId = fieldId("availability");
  const availabilityError = saving.fieldErrors.availability;
  const availabilityChoice = (
    <fieldset
      role="radiogroup"
      className={styles.availabilityChoice}
      aria-invalid={availabilityError !== undefined || undefined}
      aria-describedby={`${availabilityId}-note`}
    >
      <legend className={styles.availabilityLabel}>
        {t("Services.form.availability")}
      </legend>
      {AVAILABILITIES.map((availability, index) => (
        <label key={availability} className={styles.availabilityOption}>
          <input
            id={index === 0 ? availabilityId : undefined}
            type="radio"
            name="availability"
            value={availability}
            checked={values.availability === availability}
            aria-describedby={
              availabilityError === undefined
                ? undefined
                : `${availabilityId}-error`
            }
            onChange={() => setValues((v) => ({ ...v, availability }))}
          />
          {t(`Services.form.availabilityChoice.${availability}`)}
        </label>
      ))}
      <p id={`${availabilityId}-note`} className={formStyles.note}>
        {t("Services.form.availabilityNote")}
      </p>
      {availabilityError === undefined ? null : (
        <p id={`${availabilityId}-error`} className={formStyles.fieldError}>
          <span className={formStyles.icon} aria-hidden="true" />
          {availabilityError}
        </p>
      )}
    </fieldset>
  );

  return (
    <>
      <nav aria-label={t("Services.breadcrumb")} className={styles.breadcrumb}>
        <LeaveLink href="/admin/services">{t("Sections.services")}</LeaveLink>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{name}</span>
      </nav>
      <h1 className={styles.title}>{name}</h1>
      <form
        className={styles.serviceForm}
        aria-label={name}
        onSubmit={(event) => {
          event.preventDefault();
          // Added: the service's page is opening; a second post would add
          // the service again.
          if (mode.kind === "add" && saving.state === "saved") return;
          void saving.save(inputOf(values));
        }}
      >
        {mode.kind === "edit" && saving.state === "saved" && !dirty ? (
          <MessageBand tone="success">{t("Form.saved")}</MessageBand>
        ) : null}
        {mode.kind === "edit" &&
        mode.added &&
        saving.state === "idle" &&
        !dirty ? (
          <MessageBand tone="success">{t("Services.form.added")}</MessageBand>
        ) : null}
        <ErrorSummary
          labels={FIELDS.filter(
            (field) => saving.fieldErrors[field] !== undefined,
          ).map((field) =>
            field === "active"
              ? t("Services.form.activeSummary")
              : label(field),
          )}
        />
        <div className={styles.pair}>
          {text("name.en")}
          {text("name.es")}
        </div>
        {description("description.en")}
        {description("description.es")}
        <div className={styles.numbers}>
          {number("sessionMinutes", t("Services.form.countHint"), {
            suffix: t("Services.form.minutes"),
          })}
          {number("photoCount", t("Services.form.countHint"))}
          {number("priceCents", t("Services.form.amountHint"), {
            prefix: t("Services.form.currency"),
          })}
        </div>
        {mode.kind === "edit" ? (
          <div className={styles.availabilityText}>
            <p className={styles.availabilityLabel}>
              {t("Services.form.availability")}
            </p>
            <p className={styles.availabilityValue}>
              {t(`Services.availability.${mode.service.availability}`)}
            </p>
            <p className={formStyles.note}>
              {t("Services.form.availabilityNote")}
            </p>
          </div>
        ) : (
          availabilityChoice
        )}
        <div className={styles.activeField}>
          <label className={styles.activeChoice} htmlFor={activeId}>
            <input
              id={activeId}
              type="checkbox"
              checked={values.active}
              aria-invalid={activeError !== undefined || undefined}
              aria-describedby={
                activeError === undefined ? undefined : `${activeId}-error`
              }
              onChange={(event) =>
                setValues((v) => ({ ...v, active: event.target.checked }))
              }
            />
            {label("active")}
          </label>
          {activeError === undefined ? null : (
            <p id={`${activeId}-error`} className={formStyles.fieldError}>
              <span className={formStyles.icon} aria-hidden="true" />
              {activeError}
            </p>
          )}
        </div>
        {saving.formError === null ? null : (
          <MessageBand tone="error">{saving.formError}</MessageBand>
        )}
        <div className={styles.serviceFooter}>
          <LeaveLink className={formStyles.back} href="/admin/services">
            {t("Services.form.back")}
          </LeaveLink>
          <SaveButton
            saving={saving.saving}
            label={mode.kind === "add" ? t("Services.form.create") : undefined}
          />
        </div>
      </form>
    </>
  );
}
