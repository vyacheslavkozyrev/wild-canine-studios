import Link from "next/link";
import { adminSections, sectionMessageKey } from "../../../admin/sections";
import { adminTranslator } from "../../../i18n/admin";
import styles from "./dashboard.module.css";

/** The dashboard's shortcuts: every section but the dashboard, in order. */
export const dashboardShortcuts = adminSections.filter(
  (section): section is Exclude<typeof section, { id: "dashboard" }> =>
    section.id !== "dashboard",
);

// The dashboard (F-08 AC-023, AC-024, screens 03 and 04): the greeting with
// the owner's first name, or "Hello" alone without one, and one shortcut per
// section with its description and "Not available yet" or "Open →"; a
// section not built yet still opens its page (decision at approval 2).
export function Dashboard({ firstName }: { firstName: string | null }) {
  const t = adminTranslator();
  return (
    <>
      <h1 className={styles.greeting}>
        {firstName === null
          ? t("Dashboard.greetingNoName")
          : t("Dashboard.greeting", { name: firstName })}
      </h1>
      <p className={styles.intro}>{t("Dashboard.intro")}</p>
      <ul className={styles.shortcuts}>
        {dashboardShortcuts.map((section) => (
          <li key={section.id}>
            <Link className={styles.card} href={section.path}>
              <h2 className={styles.title}>
                {t(sectionMessageKey(section.id))}
              </h2>
              <span className={styles.description}>
                {t(`Dashboard.descriptions.${section.id}`)}
              </span>
              {section.built ? (
                <span className={styles.open}>{t("Dashboard.open")}</span>
              ) : (
                <span className={styles.status}>
                  {t("Dashboard.notAvailable")}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
