import type { DomainError } from "../result.js";

/**
 * The text of an error for a log or a response: the field path and the code
 * only, so it never carries the submitted value (F-04 AC-045).
 */
export function formatError(error: DomainError): string {
  const path = error.path?.join(".") ?? "";
  return path ? `${path}: ${error.code}` : error.code;
}
