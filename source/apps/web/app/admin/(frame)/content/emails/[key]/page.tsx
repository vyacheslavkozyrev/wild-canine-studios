import { emailMessage, type EmailTemplateDocument } from "@wcs/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdminPage } from "../../../../../../auth/guard";
import { EmailEditor } from "../../../../../../components/admin/emails/email-editor";
import styles from "../../../../../../components/admin/emails/emails.module.css";
import { FormFooter } from "../../../../../../components/admin/form/form-footer";
import { MessageBand } from "../../../../../../components/admin/form/message-band";
import { LeaveLink } from "../../../../../../components/admin/form/unsaved-changes";
import { adminTranslator } from "../../../../../../i18n/admin";
import {
  ContentReadError,
  storedEmailTemplates,
} from "../../../../../../site/content";

type EmailProps = { params: Promise<{ key: string }> };

const t = adminTranslator();

export async function generateMetadata({ params }: EmailProps) {
  const message = emailMessage((await params).key);
  return {
    title: message && t("Metadata.title", { page: message.name }),
  } satisfies Metadata;
}

/** The stored template of `key`, or `null` when the templates cannot be read
 * (F-09 AC-030). A failed read is logged by document type and code only. */
async function readTemplate(
  key: string,
): Promise<EmailTemplateDocument | null> {
  try {
    const templates = await storedEmailTemplates();
    return templates.find((template) => template.key === key) ?? null;
  } catch (error) {
    if (error instanceof ContentReadError) return null;
    throw error;
  }
}

// One email's editor at `/admin/content/emails/<key>` (F-09 AC-027, AC-030;
// screens 03, 04, 07 and 09), read fresh. An unknown key answers 404 after
// the guard, so a visitor with no session learns nothing.
export default async function EmailPage({ params }: EmailProps) {
  const { key } = await params;
  const message = emailMessage(key);
  const session = await requireAdminPage(
    message === undefined
      ? "/admin/content/emails"
      : `/admin/content/emails/${key}`,
  );
  if (session.status !== "admin") return null;
  if (message === undefined) notFound();
  const template = await readTemplate(key);
  return (
    <>
      <nav aria-label={t("Content.breadcrumb")} className={styles.breadcrumb}>
        <LeaveLink href="/admin/content">{t("Sections.content")}</LeaveLink>
        <span aria-hidden="true">›</span>
        <LeaveLink href="/admin/content/emails">
          {t("Content.emails.title")}
        </LeaveLink>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{message.name}</span>
      </nav>
      <h1 className={styles.title}>{message.name}</h1>
      <p className={styles.lead}>{message.sentWhen}</p>
      {template === null ? (
        <>
          <div className={styles.message}>
            <MessageBand tone="error">{t("Emails.unavailable")}</MessageBand>
          </div>
          <FormFooter
            backHref="/admin/content/emails"
            backLabel={t("Emails.editor.back")}
          />
        </>
      ) : (
        <EmailEditor message={message} template={template} />
      )}
    </>
  );
}
