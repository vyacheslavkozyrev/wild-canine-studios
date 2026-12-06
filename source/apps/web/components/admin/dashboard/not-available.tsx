import Link from "next/link";
import {
  ADMIN_ROOT_PATH,
  sectionMessageKey,
  type AdminSectionId,
} from "../../../admin/sections";
import { adminTranslator } from "../../../i18n/admin";
import styles from "./dashboard.module.css";

// The page of a section not built yet (F-08 AC-018, screen 06): the
// section's name as the heading, the notice and the way back.
export function NotAvailable({ section }: { section: AdminSectionId }) {
  const t = adminTranslator();
  return (
    <>
      <h1 className={styles.greeting}>{t(sectionMessageKey(section))}</h1>
      <section className={styles.notice}>
        <h2 className={styles.title}>{t("NotAvailable.title")}</h2>
        <p className={styles.description}>{t("NotAvailable.text")}</p>
        <Link className={styles.back} href={ADMIN_ROOT_PATH}>
          {t("NotAvailable.back")}
        </Link>
      </section>
    </>
  );
}
