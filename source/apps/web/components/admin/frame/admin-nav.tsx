"use client";

import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import {
  adminSections,
  currentSection,
  sectionMessageKey,
} from "../../../admin/sections";
import { LeaveLink } from "../form/unsaved-changes";
import styles from "./admin-frame.module.css";

/** The id of the admin navigation, for the phone menu's `aria-controls`. */
export const adminNavigationId = "admin-navigation";

// The side navigation of the admin frame (F-08 AC-016, screen 03): the nine
// sections of the one list (AC-019) in order, `aria-current="page"` on the
// section shown. A client component: the current path is the router's.
export function AdminNav({ waiting = null }: { waiting?: number | null }) {
  const t = useTranslations("Admin");
  const current = currentSection(usePathname());
  return (
    <nav
      id={adminNavigationId}
      className={styles.nav}
      aria-label={t("Frame.navigationLabel")}
    >
      <ul className={styles.navList}>
        {adminSections.map((section) => (
          <li key={section.id}>
            <LeaveLink
              href={section.path}
              className={styles.navLink}
              aria-current={section.id === current ? "page" : undefined}
            >
              {t(sectionMessageKey(section.id))}
              {section.id === "reviews" && waiting !== null && waiting > 0 && (
                <>
                  <span className={styles.badge} aria-hidden="true">
                    {waiting}
                  </span>
                  <span className={styles.hiddenText}>
                    {t("Frame.waitingBadge", { count: waiting })}
                  </span>
                </>
              )}
            </LeaveLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
