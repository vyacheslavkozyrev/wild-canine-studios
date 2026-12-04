import { useTranslations } from "next-intl";
import Image from "next/image";
import { Link } from "../../i18n/navigation";
import { LanguageSwitch } from "../language-switch/language-switch";
import { bookPage, homePage } from "../../site/pages";
import styles from "./header.module.css";
import { MenuButton } from "./menu-button";
import { NavLinks } from "./nav-links";

// The shared header of every page (F-05 US-001, screens 01–06 and 08): the
// skip link first, the logo leading home, the main navigation, the language
// switch and "Book a session", behind the menu button below 1024 px. The links
// point to the current language through next-intl's `Link` (AC-002).
export function Header() {
  const t = useTranslations();
  return (
    <>
      <a className={styles.skipLink} href="#main">
        {t("Header.skipToContent")}
      </a>
      <header className={styles.header}>
        <div className={styles.inner}>
          <Link
            href={homePage.path}
            className={styles.logo}
            aria-label={t("Header.homeLink")}
          >
            <Image
              className={styles.mark}
              src="/brand/mark.svg"
              alt={t("Brand.name")}
              width={48}
              height={48}
            />
            <span className={styles.wordmark}>
              <span className={styles.logoName}>{t("Brand.logoName")}</span>
              <span className={styles.logoSub}>{t("Brand.logoSub")}</span>
            </span>
          </Link>
          {/* The switch is rendered twice so the keyboard order follows each
              layout: below 1024 px logo → switch → menu button → menu links
              (screen 06), from 1024 px logo → navigation → switch → "Book a
              session" (screen 03). CSS shows one of the two. */}
          <div className={styles.menuSwitch}>
            <LanguageSwitch />
          </div>
          <MenuButton>
            <NavLinks />
            <div className={styles.switch}>
              <LanguageSwitch />
            </div>
            <Link href={bookPage.path} className={styles.book}>
              {t("Header.book")}
            </Link>
          </MenuButton>
        </div>
      </header>
    </>
  );
}
