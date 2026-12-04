"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "../../i18n/navigation";
import { navigationPages } from "../../site/pages";
import styles from "./header.module.css";

/** The id of the main navigation, named by the menu button's `aria-controls`. */
export const mainNavigationId = "main-navigation";

// The main navigation (F-05 AC-001–AC-003): the D1 navigation pages in order,
// `aria-current="page"` on the link of the page shown and on no other. A client
// component because the current path is only known in the browser's router.
export function NavLinks() {
  const t = useTranslations();
  const pathname = usePathname();
  return (
    <nav
      id={mainNavigationId}
      className={styles.nav}
      aria-label={t("Header.mainNavigation")}
    >
      <ul className={styles.navList}>
        {navigationPages.map((page) => (
          <li key={page.id}>
            <Link
              href={page.path}
              className={styles.navLink}
              aria-current={page.path === pathname ? "page" : undefined}
            >
              {t(`Navigation.${page.id}`)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
