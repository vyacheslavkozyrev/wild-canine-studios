"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { fieldId } from "./field";

// Saving an admin form (F-08 AC-028, AC-029): a value `core` refused gets
// its field's message (one per error code) and focus; any other refusal or
// failure is the form's message. The form keeps its values.

/** The answers that refuse the input; any other failure is "Couldn't save". */
const REFUSALS = [400, 404, 409, 413];

/** The field a refused path names, the first inside it, or the one holding it. */
export function fieldOfPath(
  path: unknown,
  fields: readonly string[],
): string | undefined {
  if (!Array.isArray(path) || path.length === 0) return undefined;
  const key = path.join(".");
  return (
    fields.find((field) => field === key) ??
    fields.find((field) => field.startsWith(`${key}.`)) ??
    fields.find((field) => key.startsWith(`${field}.`))
  );
}

/** One refused value: its field key and the message shown by it. */
export interface Problem {
  readonly field: string;
  readonly message: string;
  /** The line of a summary, when it is not the message. */
  readonly summary?: string;
}

export function useAdminSave<Doc>(options: {
  readonly url: string;
  readonly method?: "PUT" | "POST" | "DELETE";
  /** The form's field keys, paths joined with ".". */
  readonly fields: readonly string[];
  readonly onSaved?: (document: Doc) => void;
  /** Statuses, besides the usual ones, that are a refusal with an answer to read. */
  readonly refusedStatuses?: readonly number[];
  /** The values of the messages that take some (`version_not_greater`). */
  readonly messageValues?: Readonly<Record<string, string>>;
  /**
   * A refusal that names several fields at once (`errors` in the answer):
   * the problems in order, each with its field and message. Messages of one
   * field are joined; the first problem's field gets focus.
   */
  readonly refusals?: (
    answer: Readonly<Record<string, unknown>>,
  ) => readonly Problem[];
  /**
   * A refusal the form shows its own way: the field and the message to show
   * by it, `"failed"` for "Couldn't save", or `undefined` for the usual one.
   */
  readonly refusal?: (
    code: string,
    path: unknown,
  ) => { field: string; message: string } | "failed" | undefined;
}) {
  const t = useTranslations("Admin");
  const [state, setState] = useState<
    "idle" | "saving" | "saved" | "refused" | "failed"
  >("idle");
  const [fieldErrors, setFieldErrors] = useState<
    Readonly<Record<string, string | undefined>>
  >({});
  const [formError, setFormError] = useState<string | null>(null);
  const [problems, setProblems] = useState<readonly Problem[]>([]);
  // A new object on every refusal, so a field refused twice gets focus again.
  const [focus, setFocus] = useState<{ field: string } | null>(null);

  useEffect(() => {
    if (focus !== null) document.getElementById(fieldId(focus.field))?.focus();
  }, [focus]);

  async function save(body: unknown): Promise<Doc | null> {
    setState("saving");
    setFieldErrors({});
    setFormError(null);
    setProblems([]);
    // A form body (the photo and its fields) sets its own content type.
    const response = await fetch(options.url, {
      method: options.method ?? "PUT",
      ...(body instanceof FormData
        ? { body }
        : {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
    }).catch(() => Response.error());
    const answer: Record<string, unknown> =
      (await response.json().catch(() => null)) ?? {};
    if (response.ok) {
      setState("saved");
      options.onSaved?.(answer as Doc);
      return answer as Doc;
    }
    if (
      !REFUSALS.includes(response.status) &&
      !options.refusedStatuses?.includes(response.status)
    ) {
      setState("failed");
      setFormError(t("Form.failed"));
      return null;
    }
    const listed = options.refusals?.(answer) ?? [];
    const first = listed[0];
    if (first !== undefined) {
      const joined: Record<string, string> = {};
      for (const { field, message } of listed) {
        joined[field] =
          field in joined ? `${joined[field]} ${message}` : message;
      }
      setState("refused");
      setProblems(listed);
      setFieldErrors(joined);
      setFocus({ field: first.field });
      return null;
    }
    const own = options.refusal?.(String(answer.error), answer.path);
    if (own === "failed") {
      setState("failed");
      setFormError(t("Form.failed"));
      return null;
    }
    const code = `Errors.${String(answer.error)}`;
    const message =
      own?.message ??
      (t.has(code)
        ? t(code, options.messageValues)
        : t("Errors.invalid_input"));
    const field = own?.field ?? fieldOfPath(answer.path, options.fields);
    setState("refused");
    if (field === undefined) setFormError(message);
    else {
      setFieldErrors({ [field]: message });
      setFocus({ field });
    }
    return null;
  }

  return {
    state,
    saving: state === "saving",
    fieldErrors,
    problems,
    formError,
    save,
  };
}
