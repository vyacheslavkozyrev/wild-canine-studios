import { STUDIO_PLACEHOLDERS, type EmailMessageDefinition } from "@wcs/core";
import { adminTranslator } from "../../../i18n/admin";
import styles from "./emails.module.css";

// The placeholders a message allows (F-09 AC-027, screens 03 and 07): a sand
// chip each, "required" beside the ones the text must hold, and the
// studio-wide ones in a line below.

export function PlaceholderCard({
  message,
}: {
  message: EmailMessageDefinition;
}) {
  const t = adminTranslator();
  return (
    <section className={styles.card} aria-labelledby="email-placeholders">
      <h2 className={styles.cardTitle} id="email-placeholders">
        {t("Emails.editor.placeholdersTitle")}
      </h2>
      <p className={styles.cardLead}>{t("Emails.editor.placeholdersLead")}</p>
      <ul className={styles.chips}>
        {message.placeholders.map(({ name, required }) => (
          <li key={name}>
            <code className={styles.chip}>{`{${name}}`}</code>
            {required ? (
              <span className={styles.required}>
                {t("Emails.editor.required")}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      <p className={styles.always}>
        {t("Emails.editor.always", {
          names: STUDIO_PLACEHOLDERS.map((name) => `{${name}}`).join(" "),
        })}
      </p>
    </section>
  );
}
