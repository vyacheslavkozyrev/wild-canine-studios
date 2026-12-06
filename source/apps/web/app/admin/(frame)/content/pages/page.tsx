import { STUDIO_TIME_ZONE } from "@wcs/core";
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "../../../../../auth/guard";
import styles from "../../../../../components/admin/content/content.module.css";
import { FormFooter } from "../../../../../components/admin/form/form-footer";
import { adminTranslator } from "../../../../../i18n/admin";
import { storedPageTexts } from "../../../../../site/content";

const t = adminTranslator();
// "Dec 5, 2026" in the studio's time zone (screen 11).
const day = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: STUDIO_TIME_ZONE,
});

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Content.pages.title") }),
};

// The page texts at `/admin/content/pages` (F-08 AC-030, screen 11).
export default async function PageTextsPage() {
  const session = await requireAdminPage("/admin/content/pages");
  if (session.status !== "admin") return null;
  const pages = await storedPageTexts();
  return (
    <>
      <nav aria-label={t("Content.breadcrumb")} className={styles.breadcrumb}>
        <Link href="/admin/content">{t("Sections.content")}</Link>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{t("Content.pages.title")}</span>
      </nav>
      <h1 className={styles.title}>{t("Content.pages.title")}</h1>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{t("PageTexts.text")}</th>
            <th scope="col">{t("PageTexts.showsOn")}</th>
            <th scope="col">{t("PageTexts.lastChanged")}</th>
          </tr>
        </thead>
        <tbody>
          {pages.map((page) => (
            <tr key={page.id}>
              <th scope="row">
                <Link href={`/admin/content/pages/${page.id}`}>
                  {t(`PageTexts.names.${page.id}`)}
                </Link>
              </th>
              <td>{t(`PageTexts.shownOn.${page.id}`)}</td>
              <td>{day.format(new Date(page.updatedAt))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <FormFooter backHref="/admin/content" backLabel={t("Studio.back")} />
    </>
  );
}
