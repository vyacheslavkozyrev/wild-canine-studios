/**
 * Stable error codes returned by `core` rules. A code names what is wrong;
 * it never carries the submitted value (architecture.md §3, F-04 D6).
 */
export type ErrorCode =
  | "invalid_amount"
  | "invalid_percent"
  | "invalid_time"
  | "invalid_date"
  | "invalid_days";

/** Where the error is in the input, e.g. `["pets", 0, "name"]`. */
export type FieldPath = readonly (string | number)[];

export interface DomainError {
  readonly code: ErrorCode;
  readonly path?: FieldPath;
}

export type Result<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: DomainError };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function err<T = never>(code: ErrorCode, path?: FieldPath): Result<T> {
  return { ok: false, error: path === undefined ? { code } : { code, path } };
}
