import type { Metadata } from "next";
import { requireAdminPage } from "../../../../../auth/guard";
import styles from "../../../../../components/admin/content/content.module.css";
import { StudioForm } from "../../../../../components/admin/content/studio-form";
import { LeaveLink } from "../../../../../components/admin/form/unsaved-changes";
import { adminTranslator } from "../../../../../i18n/admin";
import { storedStudioSettings } from "../../../../../site/content";

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Content.studio.title") }),
};

// The studio settings at `/admin/content/studio` (F-08 AC-026, screens
// 08–10): the form filled with the stored settings, read fresh; a failed read
// shows the error page, logged by document type and code only.
export default async function StudioSettingsPage() {
  const session = await requireAdminPage("/admin/content/studio");
  if (session.status !== "admin") return null;
  const settings = await storedStudioSettings();
  return (
    <>
      <nav aria-label={t("Content.breadcrumb")} className={styles.breadcrumb}>
        <LeaveLink href="/admin/content">{t("Sections.content")}</LeaveLink>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{t("Content.studio.title")}</span>
      </nav>
      <h1 className={styles.title}>{t("Content.studio.title")}</h1>
      <StudioForm settings={settings} />
    </>
  );
}
