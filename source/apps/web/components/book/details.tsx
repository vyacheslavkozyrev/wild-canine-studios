"use client";

import { SESSION_REQUEST_LIMITS } from "@wcs/core";
import { useTranslations } from "next-intl";
import styles from "./booking-form.module.css";
import { errorProps, FieldError, type FieldErrors } from "./field-error";
import type { BookingFormState } from "./form-types";

// The visitor's details of the booking form (F-14 AC-011, AC-012, AC-013,
// screens 01 and 02): the session location with the service-area note, then
// name, email and phone with the input type, autocomplete and keyboard that
// suit each.

export function Details({
  state,
  serviceArea,
  errors,
  onChange,
}: {
  state: BookingFormState;
  serviceArea: string;
  errors: FieldErrors;
  onChange: (patch: Partial<BookingFormState>) => void;
}) {
  const t = useTranslations("Booking");
  const label = (key: string) => (
    <span className={styles.label}>
      {t(key)} <span aria-hidden="true">{t("requiredMark")}</span>
    </span>
  );
  return (
    <>
      <div className={styles.field}>
        <label htmlFor="location" className={styles.label}>
          {t("locationLabel")}{" "}
          <span aria-hidden="true">{t("requiredMark")}</span>
        </label>
        <input
          id="location"
          type="text"
          name="location"
          value={state.location}
          required
          maxLength={SESSION_REQUEST_LIMITS.location}
          {...errorProps(errors, "location", "location-hint location-area")}
          className={styles.input}
          onChange={(event) => onChange({ location: event.target.value })}
        />
        <span id="location-hint" className={styles.hint}>
          {t("locationHint")}
        </span>
        <span id="location-area" className={styles.areaNote}>
          {serviceArea}
        </span>
        <FieldError errors={errors} name="location" />
      </div>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t("detailsLegend")}</legend>
        <div className={styles.fields}>
          <label className={styles.field}>
            {label("nameLabel")}
            <input
              type="text"
              name="name"
              autoComplete="name"
              value={state.name}
              required
              maxLength={SESSION_REQUEST_LIMITS.name}
              {...errorProps(errors, "client.name")}
              className={styles.input}
              onChange={(event) => onChange({ name: event.target.value })}
            />
            <FieldError errors={errors} name="client.name" />
          </label>
          <label className={styles.field}>
            {label("emailLabel")}
            <input
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              value={state.email}
              required
              maxLength={SESSION_REQUEST_LIMITS.email}
              {...errorProps(errors, "client.email")}
              className={styles.input}
              onChange={(event) => onChange({ email: event.target.value })}
            />
            <FieldError errors={errors} name="client.email" />
          </label>
          <label className={styles.field}>
            {label("phoneLabel")}
            <input
              type="tel"
              name="phone"
              autoComplete="tel"
              inputMode="tel"
              value={state.phone}
              required
              maxLength={SESSION_REQUEST_LIMITS.phoneText}
              {...errorProps(errors, "client.phone")}
              className={styles.input}
              onChange={(event) => onChange({ phone: event.target.value })}
            />
            <FieldError errors={errors} name="client.phone" />
          </label>
        </div>
      </fieldset>
    </>
  );
}
