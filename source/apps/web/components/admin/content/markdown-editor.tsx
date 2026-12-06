"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { renderMarkdown } from "../../../site/markdown";
import proseStyles from "../../prose/prose.module.css";
import { AdminField } from "../form/field";
import { MessageBand } from "../form/message-band";
import styles from "./content.module.css";

// A Markdown area with "Write" and "Preview" (F-08 AC-031, D7; screen 12): the
// public pages' renderer, options and prose styles. A refused text opens in
// "Write", where its message and focus are.

const MODES = ["write", "preview"] as const;

export function MarkdownEditor(props: {
  readonly field: string;
  readonly label: string;
  readonly language: "en" | "es";
  readonly value: string;
  readonly error?: string | undefined;
  readonly onChange: (value: string) => void;
}) {
  const t = useTranslations("Admin.Markdown");
  const [mode, setMode] = useState<(typeof MODES)[number]>("write");
  const [shownError, setShownError] = useState(props.error);
  if (props.error !== shownError) {
    setShownError(props.error);
    if (props.error !== undefined) setMode("write");
  }
  const tabs = (
    <span role="group" aria-label={props.label} className={styles.tabs}>
      {MODES.map((option) => (
        <button
          key={option}
          type="button"
          className={styles.tab}
          aria-pressed={mode === option}
          onClick={() => setMode(option)}
        >
          {t(option)}
        </button>
      ))}
    </span>
  );
  let html: string | null = null;
  if (mode === "preview") {
    try {
      html = renderMarkdown(props.value, {
        placeholderTag: t(`placeholderTag.${props.language}`),
      });
    } catch {
      // A bracket outside a mark, which the public page refuses as well.
    }
  }

  return (
    <div className={styles.editor}>
      <AdminField
        field={props.field}
        label={props.label}
        error={props.error}
        aside={tabs}
      >
        {(control) => (
          <>
            <textarea
              {...control}
              lang={props.language}
              hidden={mode === "preview"}
              value={props.value}
              onChange={(event) => props.onChange(event.target.value)}
            />
            {mode === "write" ? null : html === null ? (
              <MessageBand tone="error">{t("previewFailed")}</MessageBand>
            ) : (
              <div
                lang={props.language}
                className={`${proseStyles.prose} ${styles.preview}`}
                // markdown-it with raw HTML off: only the renderer's markup.
                dangerouslySetInnerHTML={{ __html: html }}
              />
            )}
          </>
        )}
      </AdminField>
    </div>
  );
}
