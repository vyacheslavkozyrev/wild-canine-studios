import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "../../../../auth/guard";
import styles from "../../../../components/admin/content/content.module.css";
import { adminTranslator } from "../../../../i18n/admin";

const t = adminTranslator();

export const metadata: Metadata = {
  title: t("Metadata.title", { page: t("Sections.content") }),
};

/** The three parts, each at `/admin/content/<id>`. */
const parts = ["studio", "pages", "policies"] as const;

// The Content section at `/admin/content` (F-08 AC-025, screen 07): its three
// parts, each a whole-row link.
export default async function ContentPage() {
  const session = await requireAdminPage("/admin/content");
  if (session.status !== "admin") return null;
  return (
    <>
      <h1 className={styles.title}>{t("Sections.content")}</h1>
      <p className={styles.intro}>{t("Content.intro")}</p>
      <ul className={styles.parts}>
        {parts.map((part) => (
          <li key={part}>
            <Link className={styles.part} href={`/admin/content/${part}`}>
              <h2 className={styles.partTitle}>{t(`Content.${part}.title`)}</h2>
              <span className={styles.description}>
                {t(`Content.${part}.description`)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
