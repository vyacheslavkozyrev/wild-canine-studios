import { useTranslations } from "next-intl";
import styles from "./emails.module.css";

// The preview of an email (F-09 AC-029, screen 05): each language as the
// email will look, with the sample data. The server's HTML goes only into a
// sandboxed frame (no script, no same-origin access), never into this page.

export interface PreviewedEmail {
  readonly language: "en" | "es";
  readonly subject: string;
  readonly html: string;
}

export function EmailPreview({
  emails,
}: {
  emails: readonly PreviewedEmail[];
}) {
  const t = useTranslations("Admin.Emails.editor");
  return (
    <section className={styles.preview} aria-labelledby="email-preview-title">
      <h2 className={styles.previewTitle} id="email-preview-title">
        {t("previewTitle")}
      </h2>
      <p className={styles.previewNote}>{t("previewSample")}</p>
      <div className={styles.previews}>
        {emails.map(({ language, subject, html }) => (
          <div key={language} className={styles.previewCard}>
            <h3 className={styles.languageTitle}>
              {t(`language.${language}`)}
            </h3>
            <p className={styles.previewSubject} lang={language}>
              <strong>{t("previewSubject")}</strong> {subject}
            </p>
            <iframe
              className={styles.previewFrame}
              sandbox=""
              srcDoc={html}
              title={t("previewFrame", { language: t(`language.${language}`) })}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
