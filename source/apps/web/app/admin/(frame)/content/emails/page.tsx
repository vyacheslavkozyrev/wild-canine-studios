import {
  EMAIL_MESSAGES,
  type EmailRecipient,
  type EmailTemplateDocument,
} from "@wcs/core";
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "../../../../../auth/guard";
import { EmailsList } from "../../../../../components/admin/emails/emails-list";
import styles from "../../../../../components/admin/emails/emails.module.css";
import { FormFooter } from "../../../../../components/admin/form/form-footer";
import { MessageBand } from "../../../../../components/admin/form/message-band";
import { adminTranslator } from "../../../../../i18n/admin";
import {
  ContentReadError,
  storedEmailTemplates,
} from "../../../../../site/content";

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Content.emails.title") }),
};

/** The stored templates when every message of the catalog has one, or `null`:
 * no partial list (F-09 AC-030). The failed read is logged by document type
 * and code only. */
async function readTemplates(): Promise<
  readonly EmailTemplateDocument[] | null
> {
  try {
    const templates = await storedEmailTemplates();
    return EMAIL_MESSAGES.every(({ key }) =>
      templates.some((template) => template.key === key),
    )
      ? templates
      : null;
  } catch (error) {
    if (error instanceof ContentReadError) return null;
    throw error;
  }
}

const groups: readonly {
  recipient: EmailRecipient;
  title: "toClients" | "toStudio";
}[] = [
  { recipient: "client", title: "toClients" },
  { recipient: "studio", title: "toStudio" },
];

// The messages at `/admin/content/emails` (F-09 AC-026, AC-030; screens 02
// and 08), read fresh.
export default async function EmailsPage() {
  const session = await requireAdminPage("/admin/content/emails");
  if (session.status !== "admin") return null;
  const templates = await readTemplates();
  return (
    <>
      <nav aria-label={t("Content.breadcrumb")} className={styles.breadcrumb}>
        <Link href="/admin/content">{t("Sections.content")}</Link>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{t("Content.emails.title")}</span>
      </nav>
      <h1 className={styles.title}>{t("Content.emails.title")}</h1>
      <p className={styles.lead}>{t("Emails.lead")}</p>
      {templates === null ? (
        <div className={styles.message}>
          <MessageBand tone="error">{t("Emails.unavailable")}</MessageBand>
        </div>
      ) : (
        groups.map(({ recipient, title }) => (
          <EmailsList
            key={recipient}
            title={t(`Emails.${title}`)}
            messages={EMAIL_MESSAGES.filter(
              (message) => message.recipient === recipient,
            )}
            templates={templates}
          />
        ))
      )}
      <FormFooter backHref="/admin/content" backLabel={t("Studio.back")} />
    </>
  );
}
