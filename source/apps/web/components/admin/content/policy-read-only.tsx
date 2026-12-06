import type { PolicyVersionDocument } from "@wcs/core";
import { adminTranslator } from "../../../i18n/admin";
import { renderMarkdown } from "../../../site/markdown";
import proseStyles from "../../prose/prose.module.css";
import { FormFooter } from "../form/form-footer";
import { MessageBand } from "../form/message-band";
import styles from "./content.module.css";

// A published or retired version, read-only (F-08 AC-035, screen 19): the
// note, then each language's title and rendered body; no edit control.

const t = adminTranslator();
const LANGUAGES = ["en", "es"] as const;

export function PolicyReadOnly(props: {
  readonly version: PolicyVersionDocument;
  readonly policyName: string;
}) {
  const { policyId, title, body } = props.version;
  return (
    <div className={styles.form}>
      <MessageBand tone="info">{t("Policies.readOnly")}</MessageBand>
      {LANGUAGES.map((language) => {
        let html: string | null = null;
        try {
          html = renderMarkdown(body[language], {
            placeholderTag: t(`Markdown.placeholderTag.${language}`),
          });
        } catch {
          // A bracket outside a mark, which the public page refuses as well.
        }
        return (
          <section key={language} className={styles.language}>
            <h2 className={styles.languageLabel}>
              {t(`Policies.languages.${language}`)}
            </h2>
            <div lang={language} className={styles.readOnly}>
              <p className={styles.documentTitle}>{title[language]}</p>
              {html === null ? (
                <MessageBand tone="error">
                  {t("Markdown.previewFailed")}
                </MessageBand>
              ) : (
                <div
                  className={proseStyles.prose}
                  // markdown-it with raw HTML off: only the renderer's markup.
                  dangerouslySetInnerHTML={{ __html: html }}
                />
              )}
            </div>
          </section>
        );
      })}
      <FormFooter
        backHref={`/admin/content/policies/${policyId}`}
        backLabel={t("Policies.backTo", { policy: props.policyName })}
      />
    </div>
  );
}
