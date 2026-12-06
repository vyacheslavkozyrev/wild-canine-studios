import { PAGE_TEXT_IDS } from "@wcs/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdminPage } from "../../../../../../auth/guard";
import styles from "../../../../../../components/admin/content/content.module.css";
import { PageTextForm } from "../../../../../../components/admin/content/page-text-form";
import { LeaveLink } from "../../../../../../components/admin/form/unsaved-changes";
import { adminTranslator } from "../../../../../../i18n/admin";
import { storedPageText } from "../../../../../../site/content";

type PageTextProps = { params: Promise<{ pageId: string }> };

const t = adminTranslator();

/** The page text `params` names, if it names one. */
const pageTextIdOf = (params: PageTextProps["params"]) =>
  params.then(({ pageId }) => PAGE_TEXT_IDS.find((id) => id === pageId));

export async function generateMetadata({ params }: PageTextProps) {
  const id = await pageTextIdOf(params);
  const page = id && t(`PageTexts.names.${id}`);
  return { title: page && t("Metadata.title", { page }) } satisfies Metadata;
}

// A page text's editor (F-08 AC-030 to AC-032, screen 12); any other id
// answers 404 after the guard, so a visitor with no session learns nothing.
export default async function PageTextPage({ params }: PageTextProps) {
  const id = await pageTextIdOf(params);
  const session = await requireAdminPage(
    id === undefined ? "/admin/content/pages" : `/admin/content/pages/${id}`,
  );
  if (session.status !== "admin") return null;
  if (id === undefined) notFound();
  const page = await storedPageText(id);
  const name = t(`PageTexts.names.${id}`);
  return (
    <>
      <nav aria-label={t("Content.breadcrumb")} className={styles.breadcrumb}>
        <LeaveLink href="/admin/content">{t("Sections.content")}</LeaveLink>
        <span aria-hidden="true">›</span>
        <LeaveLink href="/admin/content/pages">
          {t("Content.pages.title")}
        </LeaveLink>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{name}</span>
      </nav>
      <h1 className={styles.title}>{name}</h1>
      <p className={styles.intro}>{t("PageTexts.intro")}</p>
      <PageTextForm page={page} />
    </>
  );
}
