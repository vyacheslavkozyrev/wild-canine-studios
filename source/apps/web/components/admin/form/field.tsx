"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import styles from "./form.module.css";

// The labelled field of the admin forms (F-08 screens 08–10): label,
// "(optional)", hint, and a refused value's message the control names (AC-028);
// a note below the field (F-11 screens 01 and 03).

/** The element id of a field key (`serviceArea.radiusMiles`). */
export function fieldId(field: string): string {
  return `admin-field-${field.replaceAll(".", "-")}`;
}

export interface ControlProps {
  readonly id: string;
  readonly className: string;
  readonly "aria-invalid": true | undefined;
  readonly "aria-describedby": string | undefined;
}

export interface AdminFieldProps {
  /** The path of the field's value in the document, joined with ".". */
  readonly field: string;
  readonly label: string;
  readonly hint?: string;
  /** A note below the field (and its message), read with the field. */
  readonly note?: string;
  readonly optional?: boolean;
  readonly error?: string | undefined;
  /** Controls at the right end of the label row ("Write" / "Preview"). */
  readonly aside?: ReactNode;
  readonly children: (control: ControlProps) => ReactNode;
}

export function AdminField(props: AdminFieldProps) {
  const t = useTranslations("Admin.Form");
  const id = fieldId(props.field);
  const refused = props.error !== undefined;
  const described = [
    props.hint && `${id}-hint`,
    refused && `${id}-error`,
    props.note && `${id}-note`,
  ];
  return (
    <div className={styles.field}>
      <div className={styles.labelRow}>
        <label htmlFor={id}>
          {props.label}
          {props.optional === true ? (
            <span className={styles.optional}> {t("optional")}</span>
          ) : null}
        </label>
        {props.hint === undefined ? null : (
          <span id={`${id}-hint`} className={styles.hint}>
            {props.hint}
          </span>
        )}
        {props.aside}
      </div>
      {props.children({
        id,
        className: styles.control ?? "",
        "aria-invalid": refused || undefined,
        "aria-describedby": described.filter(Boolean).join(" ") || undefined,
      })}
      {refused ? (
        <p id={`${id}-error`} className={styles.fieldError}>
          <span className={styles.icon} aria-hidden="true" />
          {props.error}
        </p>
      ) : null}
      {props.note === undefined ? null : (
        <p id={`${id}-note`} className={styles.note}>
          {props.note}
        </p>
      )}
    </div>
  );
}
