"use client";

import {
  filterNameProblems,
  MAX_FILTER_NAME_LENGTH,
  type LocalizedText,
} from "@wcs/core";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { fieldId } from "../form/field";
import { useAdminSave } from "../form/use-admin-save";

// The two name fields of "Add a filter" and "Rename" (F-31 AC-007, AC-008;
// screens 01 to 03): the wrong fields get their messages at once, the first
// gets focus and the typed text stays (as F-11 AC-009). `core` checks again
// on the server and its refusal is shown the same way.

export const FILTERS_URL = "/api/admin/portfolio/filters";

type Language = "en" | "es";
const LANGUAGES: readonly Language[] = ["en", "es"];

export interface Notice {
  readonly tone: "success" | "error";
  readonly text: string;
}

export function useFilterNameForm(options: {
  readonly method: "POST" | "PUT";
  /** Makes the field ids of this form its own ("add", "rename"). */
  readonly scope: string;
  /** The key of the filter being renamed; none when adding. */
  readonly filterKey?: string;
  readonly initial: LocalizedText;
  /** The names of the other filters, which this one may not repeat. */
  readonly others: readonly LocalizedText[];
  readonly savedText: string;
  readonly onSaved: () => void;
  readonly onNotice: (notice: Notice | null) => void;
}) {
  const t = useTranslations("Admin.PortfolioFilters");
  const general = useTranslations("Admin.Errors");
  const { scope, onNotice, onSaved, savedText } = options;
  const fieldOf = (language: Language) => `${scope}.name.${language}`;
  const [name, setName] = useState<LocalizedText>(options.initial);
  const [clientErrors, setClientErrors] = useState<
    Partial<Record<Language, string>>
  >({});
  const [focus, setFocus] = useState<{ language: Language } | null>(null);

  const saving = useAdminSave<unknown>({
    url: FILTERS_URL,
    method: options.method,
    fields: LANGUAGES.map(fieldOf),
    onSaved: () => {
      onNotice({ tone: "success", text: savedText });
      onSaved();
    },
    refusal: (code, path) => {
      if (!Array.isArray(path) || path[0] !== "name") {
        return code === "invalid_count"
          ? { field: fieldOf("en"), message: t("limit") }
          : undefined;
      }
      const language: Language = path[1] === "es" ? "es" : "en";
      const message =
        code === "duplicate_name"
          ? t("errors.duplicate", { name: name[language].trim() })
          : code === "required"
            ? t("errors.required", { language })
            : code === "too_long"
              ? t("errors.tooLong", { max: MAX_FILTER_NAME_LENGTH })
              : general.has(code)
                ? general(code)
                : general("invalid_input");
      return { field: fieldOf(language), message };
    },
  });

  useEffect(() => {
    if (focus !== null) {
      document.getElementById(fieldId(fieldOf(focus.language)))?.focus();
    }
    // The ids depend on the scope only, which never changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  const failure = saving.formError;
  useEffect(() => {
    if (failure !== null) onNotice({ tone: "error", text: failure });
  }, [failure, onNotice]);

  function problems(): Partial<Record<Language, string>> {
    const found: Partial<Record<Language, string>> = {};
    const wrong = filterNameProblems(name, options.others);
    for (const language of LANGUAGES) {
      const problem = wrong[language];
      if (problem === "required") {
        found[language] = t("errors.required", { language });
      } else if (problem === "too_long") {
        found[language] = t("errors.tooLong", { max: MAX_FILTER_NAME_LENGTH });
      } else if (problem === "duplicate_name") {
        found[language] = t("errors.duplicate", {
          name: name[language].trim(),
        });
      }
    }
    return found;
  }

  async function submit(): Promise<void> {
    if (saving.saving) return;
    onNotice(null);
    const found = problems();
    setClientErrors(found);
    const first = LANGUAGES.find((language) => found[language] !== undefined);
    if (first !== undefined) {
      setFocus({ language: first });
      return;
    }
    const saved = await saving.save({
      ...(options.filterKey === undefined ? {} : { key: options.filterKey }),
      name: { en: name.en.trim(), es: name.es.trim() },
    });
    if (saved !== null && options.method === "POST") setName(options.initial);
  }

  const errorOf = (language: Language): string | undefined =>
    saving.fieldErrors[fieldOf(language)] ?? clientErrors[language];
  return {
    name,
    fieldOf,
    errorOf,
    setName: (language: Language, value: string) =>
      setName((current) => ({ ...current, [language]: value })),
    saving: saving.saving,
    submit,
  };
}
