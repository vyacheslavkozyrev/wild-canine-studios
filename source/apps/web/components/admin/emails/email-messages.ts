import type { Problem } from "../form/use-admin-save";

// The words for the problems a refused email save names (F-09 AC-028): one
// per error of the answer's `errors`, beside its field.

interface Translate {
  (key: string, values?: Record<string, string>): string;
  has: (key: string) => boolean;
}

// Keys held in constants: the translator here is the form's, namespaced "Admin".
const SUMMARY_LINE = "Emails.editor.summaryLine";
const INVALID = "Errors.invalid_input";
const FIELDS = ["subject.en", "body.en", "subject.es", "body.es"];

/** The field key of a refused path (`["body", "es"]`), if it names a field. */
function fieldOf(path: unknown): string | undefined {
  if (!Array.isArray(path)) return undefined;
  const key = path.join(".");
  return FIELDS.includes(key) ? key : undefined;
}

/**
 * The problems of an answer `{ error: "invalid_input", errors: [...] }`, in
 * the order the server gave them. An error that names no field of the form is
 * left out; the caller shows its usual message when none is left.
 */
export function emailProblems(
  t: Translate,
  answer: Readonly<Record<string, unknown>>,
): Problem[] {
  if (answer.error !== "invalid_input" || !Array.isArray(answer.errors)) {
    return [];
  }
  const problems: Problem[] = [];
  for (const item of answer.errors as unknown[]) {
    if (typeof item !== "object" || item === null) continue;
    const { code, path, name } = item as Record<string, unknown>;
    const field = fieldOf(path);
    if (field === undefined || typeof code !== "string") continue;
    const values = {
      name: typeof name === "string" ? `{${name}}` : "",
      language: t(`Emails.editor.language.${field.slice(-2)}`),
    };
    const key = `Emails.editor.errors.${code}`;
    const message = t.has(key)
      ? t(key, values)
      : t.has(`Errors.${code}`)
        ? t(`Errors.${code}`)
        : t(INVALID);
    const summaryKey = `${key}_summary`;
    const label = t(`Emails.editor.fields.${field}`);
    problems.push({
      field,
      message,
      summary: t(SUMMARY_LINE, {
        field: label,
        message: t.has(summaryKey) ? t(summaryKey, values) : message,
      }),
    });
  }
  return problems;
}
