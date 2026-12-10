import type { EmailMessageDefinition, EmailTemplateDocument } from "@wcs/core";
import Link from "next/link";
import { adminTranslator } from "../../../i18n/admin";
import styles from "./emails.module.css";

// One group of the messages (F-09 AC-026, screen 02): a table from 1024 px,
// each row a card below. The name opens the message's page; the tags show the
// languages its template has.

export function EmailsList({
  title,
  messages,
  templates,
}: {
  title: string;
  messages: readonly EmailMessageDefinition[];
  templates: readonly EmailTemplateDocument[];
}) {
  const t = adminTranslator();
  const titleId = `emails-${messages[0]?.recipient ?? "none"}`;
  return (
    <section className={styles.group}>
      <h2 className={styles.groupTitle} id={titleId}>
        {title}
      </h2>
      <table className={styles.table} aria-labelledby={titleId}>
        <thead>
          <tr>
            {(["message", "sentWhen", "languages"] as const).map((column) => (
              <th key={column} scope="col">
                {t(`Emails.columns.${column}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {messages.map((message) => {
            const template = templates.find(({ key }) => key === message.key);
            const languages =
              template?.subject.es === undefined
                ? (["en"] as const)
                : (["en", "es"] as const);
            return (
              <tr key={message.key} className={styles.row}>
                <th scope="row" className={styles.name}>
                  <Link href={`/admin/content/emails/${message.key}`}>
                    {message.name}
                  </Link>
                </th>
                <td className={styles.sentWhen}>{message.sentWhen}</td>
                <td className={styles.tags}>
                  {languages.map((language) => (
                    <span key={language} className={styles.tag}>
                      {t(`Emails.languages.${language}`)}
                    </span>
                  ))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
