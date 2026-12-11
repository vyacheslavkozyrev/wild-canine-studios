import styles from "./booking-form.module.css";

// The message a refused field shows below it (F-14 AC-017, screen 05). The
// form keeps one message per field, under the field's key (the refused path
// joined with "."); the field points at it with `aria-describedby`.

export type FieldErrors = Readonly<Record<string, string>>;

export const errorId = (key: string) => `error-${key.replaceAll(".", "-")}`;

/** The attributes a refused field carries: invalid, and described by its message. */
export function errorProps(
  errors: FieldErrors,
  key: string,
  describedBy = "",
): { "aria-invalid"?: true; "aria-describedby"?: string } {
  const ids = [describedBy, errors[key] !== undefined ? errorId(key) : ""]
    .filter((id) => id !== "")
    .join(" ");
  return {
    ...(errors[key] !== undefined && { "aria-invalid": true as const }),
    ...(ids !== "" && { "aria-describedby": ids }),
  };
}

export function FieldError({
  errors,
  name,
}: {
  errors: FieldErrors;
  name: string;
}) {
  const message = errors[name];
  if (message === undefined) return null;
  return (
    <p id={errorId(name)} className={styles.error}>
      <span aria-hidden="true">⚠ </span>
      {message}
    </p>
  );
}
